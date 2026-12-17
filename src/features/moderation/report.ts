import { ReportStatus, ReviewStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { ReviewActionError, lockBuyer } from "@/features/reviews/shared";
import { isSupportedPlatform } from "@/lib/platforms";

export const REPORT_REASON_LABELS = {
  fake_or_coordinated: "گزارش جعلی یا هماهنگ",
  duplicate_or_spam: "گزارش تکراری یا هرزنامه",
  abusive_or_private: "محتوای توهین‌آمیز یا اطلاعات خصوصی",
  other: "دلیل دیگر",
} as const;

export type ReportReasonCode = keyof typeof REPORT_REASON_LABELS;

export function isReportReasonCode(value: string): value is ReportReasonCode {
  return Object.hasOwn(REPORT_REASON_LABELS, value);
}

export async function submitReviewReport({
  userId,
  reviewId,
  reasonCode,
  details,
  now = new Date(),
}: {
  userId: number;
  reviewId: number;
  reasonCode: ReportReasonCode;
  details: string;
  now?: Date;
}) {
  const detail = details.trim();
  if (detail.length > 200) {
    throw new ReviewActionError("report_details_too_long", 422);
  }

  return prisma.$transaction(async (transaction) => {
    await lockBuyer(transaction, userId);

    const [review] = await transaction.$queryRaw<
      { id: number; user_id: number; page_id: number; status: string }[]
    >`
      SELECT "id", "user_id", "page_id", "status"::text AS status
      FROM "reviews"
      WHERE "id" = ${reviewId}
      FOR UPDATE
    `;
    if (!review) {
      throw new ReviewActionError("review_not_found", 404);
    }
    if (review.status !== ReviewStatus.published) {
      throw new ReviewActionError("review_not_reportable", 404);
    }
    if (review.user_id === userId) {
      throw new ReviewActionError("cannot_report_own_review", 403);
    }

    const activeReport = await transaction.report.findFirst({
      where: { reviewId, userId, status: ReportStatus.open },
      select: { id: true },
    });
    if (activeReport) {
      throw new ReviewActionError("report_already_open", 409);
    }

    const rateLimit = await consumeRateLimit(
      "review-reports",
      String(userId),
      5,
      24 * 60 * 60 * 1000,
      transaction,
      now,
    );
    if (!rateLimit.allowed) {
      throw new ReviewActionError("report_rate_limit", 429);
    }

    const report = await transaction.report.create({
      data: {
        reviewId,
        userId,
        reasonCode,
        reason: detail
          ? `${REPORT_REASON_LABELS[reasonCode]}: ${detail}`
          : REPORT_REASON_LABELS[reasonCode],
        status: ReportStatus.open,
        createdAt: now,
        updatedAt: now,
      },
      select: { id: true },
    });

    const [cluster] = await transaction.$queryRaw<{ reporter_count: number }[]>`
      SELECT COUNT(DISTINCT reports."user_id")::integer AS reporter_count
      FROM "reports"
      JOIN "users" ON "users"."id" = reports."user_id"
      WHERE reports."review_id" = ${reviewId}
        AND reports."created_at" >= ${new Date(now.getTime() - 24 * 60 * 60 * 1000)}
        AND "users"."created_at" IS NOT NULL
        AND "users"."created_at" <= reports."created_at" - INTERVAL '24 hours'
    `;
    const page = await transaction.page.findUnique({
      where: { id: review.page_id },
      select: { platform: true, handle: true },
    });
    if (!page) {
      throw new Error(`Review ${reviewId} references a missing page`);
    }
    if (!isSupportedPlatform(page.platform)) {
      throw new ReviewActionError("review_not_reportable", 404);
    }

    return {
      id: report.id,
      clustered: (cluster?.reporter_count ?? 0) >= 3,
      redirectPath: `/pages/${page.platform}/${encodeURIComponent(page.handle)}?status=report-submitted`,
    };
  }, { timeout: 15_000 });
}
