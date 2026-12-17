import { ReviewStatus } from "@prisma/client";
import { requireAdmin, requireSameOrigin } from "@/lib/auth/guards";
import { authError, formError, formResponse, readFormFields } from "@/lib/auth/http";
import { prisma } from "@/lib/db";

type RouteContext = { params: Promise<{ reviewId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }
  const guard = await requireAdmin(request);
  if (!guard.ok) {
    return guard.response;
  }

  const { reviewId: rawId } = await context.params;
  const reviewId = Number(rawId);
  if (!Number.isSafeInteger(reviewId) || reviewId < 1) {
    return authError("Invalid review ID", 400);
  }
  const fields = await readFormFields(request);
  const reason = fields.reason?.trim() ?? "";
  if (
    !["approve_for_score", "hide"].includes(fields.action ?? "") ||
    !reason ||
    reason.length > 1000
  ) {
    return formError(request, 422, "invalid_moderation_action", "/admin/review-risk");
  }

  const now = new Date();
  const action = fields.action;
  const result = await prisma.$transaction(async (transaction) => {
    const [locked] = await transaction.$queryRaw<{ id: number }[]>`
      SELECT "id" FROM "reviews" WHERE "id" = ${reviewId} FOR UPDATE
    `;
    if (!locked) {
      return "not_found";
    }

    const review = await transaction.review.findUnique({
      where: { id: reviewId },
      select: { id: true, status: true },
    });
    if (!review) {
      return "not_found";
    }

    if (action === "approve_for_score") {
      if (review.status === ReviewStatus.hidden) {
        return "hidden";
      }
      await transaction.review.update({
        where: { id: reviewId },
        data: {
          scoreApprovedAt: now,
          status: ReviewStatus.published,
          heldFromScore: false,
          scoreHoldReasons: [],
        },
      });
      await transaction.adminAction.create({
        data: {
          adminId: guard.session.userId,
          action: "review_score_approved",
          targetType: "review",
          targetId: reviewId,
          reason,
          createdAt: now,
        },
      });
      return "approved";
    }

    if (review.status === ReviewStatus.hidden) {
      return "hidden";
    }
    await transaction.review.update({
      where: { id: reviewId },
      data: { status: ReviewStatus.hidden, hiddenReason: reason },
    });
    await transaction.adminAction.create({
      data: {
        adminId: guard.session.userId,
        action: "review_hidden",
        targetType: "review",
        targetId: reviewId,
        reason,
        createdAt: now,
      },
    });

    const openReports = await transaction.report.findMany({
      where: { reviewId, status: "open" },
      select: { id: true },
    });
    await transaction.report.updateMany({
      where: { reviewId, status: "open" },
      data: { status: "resolved", adminNote: reason, updatedAt: now },
    });
    for (const report of openReports) {
      await transaction.adminAction.create({
        data: {
          adminId: guard.session.userId,
          action: "report_resolved",
          targetType: "report",
          targetId: report.id,
          reason,
          createdAt: now,
        },
      });
    }
    return "hidden_now";
  }, { timeout: 15_000 });

  if (result === "not_found") {
    return authError("Review not found", 404);
  }
  if (result === "hidden") {
    return formError(request, 409, "review_already_hidden", "/admin/review-risk");
  }
  return formResponse(
    request,
    200,
    result === "approved" ? "review_score_approved" : "review_hidden",
    "/admin/review-risk",
  );
}
