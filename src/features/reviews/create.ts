import { ReviewStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { isSupportedPlatform } from "@/lib/platforms";
import type { ReviewInput } from "@/lib/reviews/validation";
import { lockBuyer, ReviewActionError, startOfUtcDay } from "./shared";

const NEW_ACCOUNT_AGE_DAYS = 3;
const NEW_ACCOUNT_DAILY_LIMIT = 2;
const REVIEW_HOURLY_LIMIT = 5;
const REVIEW_HOURLY_WINDOW_MS = 60 * 60 * 1000;

export async function createBuyerReview({
  userId,
  pageId,
  input,
  now = new Date(),
}: {
  userId: number;
  pageId: number;
  input: ReviewInput;
  now?: Date;
}) {
  return prisma.$transaction(async (transaction) => {
    const user = await lockBuyer(transaction, userId);
    const [page] = await transaction.$queryRaw<
      { id: number; platform: string }[]
    >`
      SELECT "id", "platform"::text AS platform
      FROM "pages"
      WHERE "id" = ${pageId}
      FOR UPDATE
    `;

    if (!page || !isSupportedPlatform(page.platform)) {
      throw new ReviewActionError("page_not_found", 404);
    }

    const existing = await transaction.review.findFirst({
      where: { userId, pageId },
      select: { id: true },
    });
    if (existing) {
      throw new ReviewActionError("review_already_submitted", 409);
    }

    const newAccount =
      user.createdAt !== null &&
      user.createdAt.getTime() > now.getTime() - NEW_ACCOUNT_AGE_DAYS * 86_400_000;

    if (newAccount) {
      const todayReviewCount = await transaction.review.count({
        where: {
          userId,
          createdAt: { gte: startOfUtcDay(now) },
        },
      });
      if (todayReviewCount >= NEW_ACCOUNT_DAILY_LIMIT) {
        throw new ReviewActionError("new_account_daily_limit", 429);
      }
    }

    const rateLimit = await consumeRateLimit(
      "review-submissions",
      String(userId),
      REVIEW_HOURLY_LIMIT,
      REVIEW_HOURLY_WINDOW_MS,
      transaction,
      now,
    );
    if (!rateLimit.allowed) {
      throw new ReviewActionError("review_rate_limit", 429);
    }

    const review = await transaction.review.create({
      data: {
        userId,
        pageId,
        rating: input.rating,
        outcome: input.outcome,
        body: input.body,
        amount: input.amount,
        purchasedAt: input.purchasedAt,
        status: ReviewStatus.pending,
        scoreWeight: newAccount ? "0.25" : "1.00",
        reviewerIsNewAccount: newAccount,
        heldFromScore: false,
        scoreHoldReasons: [],
        riskScore: 0,
        riskReasonCodes: [],
        createdAt: now,
        updatedAt: now,
      },
      select: { id: true },
    });

    await transaction.reviewSubmissionEvent.create({
      data: {
        userId,
        pageId,
        reviewId: review.id,
        eventType: "review_submitted",
        createdAt: now,
      },
    });

    return review;
  }, { timeout: 15_000 });
}
