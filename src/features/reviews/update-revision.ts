import { Prisma, ReviewRevisionStatus, ReviewStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  evaluateRiskFromDatabase,
} from "@/lib/risk/evaluate";
import {
  RISK_SCORING_VERSION,
  type RiskSubject,
} from "@/lib/risk/signals";
import type { ReviewInput } from "@/lib/reviews/validation";
import { lockBuyer, ReviewActionError, startOfUtcDay } from "./shared";
import type { ProofMetadata } from "@/lib/storage/proof";

const REVIEW_EDIT_LIMIT = 3;
const REVIEW_EDIT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const USER_DAILY_EDIT_LIMIT = 5;

export async function proposeBuyerReviewRevision({
  userId,
  reviewId,
  input,
  removeProof,
  proof,
  now = new Date(),
}: {
  userId: number;
  reviewId: number;
  input: ReviewInput;
  removeProof: boolean;
  proof?: ProofMetadata | null;
  now?: Date;
}) {
  return prisma.$transaction(async (transaction) => {
    await lockBuyer(transaction, userId);

    const [reviewLock] = await transaction.$queryRaw<{ id: number }[]>`
      SELECT "id" FROM "reviews" WHERE "id" = ${reviewId} FOR UPDATE
    `;
    if (!reviewLock) {
      throw new ReviewActionError("review_not_found", 404);
    }

    const review = await transaction.review.findUnique({
      where: { id: reviewId },
      select: {
        id: true,
        userId: true,
        pageId: true,
        rating: true,
        outcome: true,
        body: true,
        amount: true,
        purchasedAt: true,
        proofPath: true,
        status: true,
        createdAt: true,
        heldFromScore: true,
        proofVerifiedAt: true,
        user: { select: { createdAt: true } },
      },
    });

    if (!review) {
      throw new ReviewActionError("review_not_found", 404);
    }
    if (review.userId !== userId || review.status === ReviewStatus.hidden) {
      throw new ReviewActionError("review_not_editable", 403);
    }

    const pendingRevision = await transaction.reviewRevision.findUnique({
      where: { pendingReviewId: reviewId },
      select: { id: true },
    });
    if (pendingRevision) {
      throw new ReviewActionError("review_edit_already_pending", 409);
    }

    const reviewLimitWindowStart = new Date(now.getTime() - REVIEW_EDIT_WINDOW_MS);
    const recentReviewEdits = await transaction.reviewRevision.count({
      where: {
        reviewId,
        userId,
        createdAt: { gte: reviewLimitWindowStart },
      },
    });
    if (recentReviewEdits >= REVIEW_EDIT_LIMIT) {
      throw new ReviewActionError("review_edit_review_limit", 429);
    }

    const todayEditCount = await transaction.reviewRevision.count({
      where: {
        userId,
        createdAt: { gte: startOfUtcDay(now) },
      },
    });
    if (todayEditCount >= USER_DAILY_EDIT_LIMIT) {
      throw new ReviewActionError("review_edit_daily_limit", 429);
    }

    const beforeSnapshot: Prisma.InputJsonObject = {
      rating: review.rating,
      outcome: review.outcome,
      body: review.body,
      amount: review.amount === null ? null : Number(review.amount),
      purchased_at: review.purchasedAt?.toISOString().slice(0, 10) ?? null,
      proof_path: review.proofPath,
    };
    const proposedSnapshot: Prisma.InputJsonObject = {
      rating: input.rating,
      outcome: input.outcome,
      body: input.body,
      amount: input.amount === null ? null : Number(input.amount),
      purchased_at: input.purchasedAt?.toISOString().slice(0, 10) ?? null,
      proof_path: proof?.storageKey ?? (removeProof ? null : review.proofPath),
    };

    const proposedProofPath =
      proof?.storageKey ?? (removeProof ? null : review.proofPath);
    const subject: RiskSubject = {
      id: review.id,
      userId: review.userId,
      pageId: review.pageId,
      rating: input.rating,
      outcome: input.outcome,
      body: input.body,
      status: review.status,
      createdAt: review.createdAt ?? now,
      userCreatedAt: review.user.createdAt,
      proofVerifiedAt:
        proposedProofPath === review.proofPath ? review.proofVerifiedAt : null,
      scoreApprovedAt: null,
      heldFromScore: review.heldFromScore,
      assessmentAt: now,
    };
    const assessment = await evaluateRiskFromDatabase(transaction, subject);

    const revision = await transaction.reviewRevision.create({
      data: {
        reviewId,
        userId,
        pendingReviewId: reviewId,
        status: ReviewRevisionStatus.pending,
        beforeSnapshot,
        proposedSnapshot,
        riskScore: assessment.score,
        riskReasonCodes: assessment.reasonCodes,
        riskScoringVersion: RISK_SCORING_VERSION,
        riskAssessedAt: now,
        createdAt: now,
        updatedAt: now,
      },
      select: { id: true },
    });

    if (proof) {
      await transaction.proofAsset.create({
        data: {
          reviewId,
          uploadedById: userId,
          storageKey: proof.storageKey,
          mimeType: proof.mimeType,
          byteSize: proof.byteSize,
          sha256: proof.sha256,
          width: proof.width,
          height: proof.height,
          createdAt: now,
        },
      });
    }

    await transaction.reviewSubmissionEvent.create({
      data: {
        userId,
        pageId: review.pageId,
        reviewId,
        eventType: "review_revision_proposed",
        createdAt: now,
      },
    });

    return revision;
  }, { timeout: 15_000 });
}
