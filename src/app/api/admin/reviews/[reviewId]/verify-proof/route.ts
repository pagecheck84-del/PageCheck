import { ReviewStatus } from "@prisma/client";
import {
  evaluateRiskFromDatabase,
  persistReviewRisk,
} from "@/lib/risk/evaluate";
import type { RiskSubject } from "@/lib/risk/signals";
import { requireAdmin, requireSameOrigin } from "@/lib/auth/guards";
import { authError, formError, formResponse, readFormFields } from "@/lib/auth/http";
import { prisma } from "@/lib/db";
import { getPrivateProof } from "@/lib/storage/proof";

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
  const reason = (await readFormFields(request)).reason?.trim() ?? "";
  if (!reason || reason.length > 1000) {
    return formError(request, 422, "invalid_reason", "/admin/reviews");
  }

  const review = await prisma.review.findUnique({
    where: { id: reviewId },
    select: {
      id: true,
      proofPath: true,
      proofVerifiedAt: true,
      status: true,
      heldFromScore: true,
      scoreApprovedAt: true,
      userId: true,
      pageId: true,
      rating: true,
      outcome: true,
      body: true,
      createdAt: true,
      user: { select: { createdAt: true } },
    },
  });
  if (!review?.proofPath || review.proofVerifiedAt) {
    return formError(request, 409, "proof_not_verifiable", "/admin/reviews");
  }

  const asset = await prisma.proofAsset.findFirst({
    where: {
      reviewId,
      storageKey: review.proofPath,
      verificationState: "pending",
    },
    select: { id: true, storageKey: true },
  });
  if (!asset) {
    return formError(request, 409, "proof_not_verifiable", "/admin/reviews");
  }

  try {
    const storedProof = await getPrivateProof(asset.storageKey);
    if (storedProof?.statusCode !== 200 || !storedProof.stream) {
      return formError(request, 404, "proof_not_found", "/admin/reviews");
    }
    await storedProof.stream.cancel();
  } catch {
    console.error("Private proof storage verification failed");
    return formError(request, 503, "proof_storage_unavailable", "/admin/reviews");
  }

  const now = new Date();
  const result = await prisma.$transaction(async (transaction) => {
    const [locked] = await transaction.$queryRaw<
      { id: number; status: string; proof_path: string | null; proof_verified_at: Date | null }[]
    >`
      SELECT "id", "status"::text AS "status", "proof_path", "proof_verified_at"
      FROM "reviews"
      WHERE "id" = ${reviewId}
      FOR UPDATE
    `;
    if (!locked) {
      return "not_found";
    }
    if (
      locked.proof_path !== asset.storageKey ||
      locked.proof_verified_at !== null
    ) {
      return "conflict";
    }

    const currentReview = await transaction.review.findUniqueOrThrow({
      where: { id: reviewId },
      include: { user: { select: { createdAt: true } } },
    });
    await transaction.proofAsset.update({
      where: { id: asset.id },
      data: {
        verificationState: "verified",
        verifiedAt: now,
        verifiedById: guard.session.userId,
      },
    });
    await transaction.review.update({
      where: { id: reviewId },
      data: { proofVerifiedAt: now, updatedAt: now },
    });

    const subject: RiskSubject = {
      id: currentReview.id,
      userId: currentReview.userId,
      pageId: currentReview.pageId,
      rating: currentReview.rating,
      outcome: currentReview.outcome,
      body: currentReview.body,
      status: currentReview.status,
      createdAt: currentReview.createdAt ?? now,
      userCreatedAt: currentReview.user.createdAt,
      proofVerifiedAt: now,
      scoreApprovedAt: currentReview.scoreApprovedAt,
      heldFromScore: currentReview.heldFromScore,
      assessmentAt: now,
    };
    const assessment = await evaluateRiskFromDatabase(transaction, subject);
    await persistReviewRisk(transaction, {
      reviewId,
      assessment,
      assessedAt: now,
      previousStatus: currentReview.status,
      previousHeldFromScore: currentReview.heldFromScore,
      preserveState:
        currentReview.status === ReviewStatus.hidden ||
        currentReview.scoreApprovedAt !== null,
    });
    await transaction.adminAction.create({
      data: {
        adminId: guard.session.userId,
        action: "review_proof_verified",
        targetType: "review",
        targetId: reviewId,
        reason,
        createdAt: now,
      },
    });
    return "verified";
  }, { timeout: 15_000 });

  if (result === "not_found") {
    return authError("Review not found", 404);
  }
  if (result === "conflict") {
    return formError(request, 409, "proof_not_verifiable", "/admin/reviews");
  }
  return formResponse(request, 200, "review_proof_verified", "/admin/reviews");
}
