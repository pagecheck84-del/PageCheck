import { ReviewStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { isSupportedPlatform } from "@/lib/platforms";
import {
  evaluateRiskFromDatabase,
  persistReviewRisk,
  rescoreRelatedLiveReviews,
} from "@/lib/risk/evaluate";
import type { RiskSubject } from "@/lib/risk/signals";
import type { ReviewInput } from "@/lib/reviews/validation";
import { lockBuyer, ReviewActionError, startOfUtcDay } from "./shared";
import type { ProofMetadata } from "@/lib/storage/proof";

const NEW_ACCOUNT_AGE_DAYS = 3;
const NEW_ACCOUNT_DAILY_LIMIT = 2;
const REVIEW_HOURLY_LIMIT = 5;
const REVIEW_HOURLY_WINDOW_MS = 60 * 60 * 1000;

export async function createBuyerReview({
  userId,
  pageId,
  input,
  proof,
  now = new Date(),
}: {
  userId: number;
  pageId: number;
  input: ReviewInput;
  proof?: ProofMetadata | null;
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
        proofPath: proof?.storageKey ?? null,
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
      select: {
        id: true,
        userId: true,
        pageId: true,
        rating: true,
        outcome: true,
        body: true,
        status: true,
        createdAt: true,
        proofVerifiedAt: true,
        scoreApprovedAt: true,
        heldFromScore: true,
      },
    });

    if (proof) {
      await transaction.proofAsset.create({
        data: {
          reviewId: review.id,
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
        pageId,
        reviewId: review.id,
        eventType: "review_submitted",
        createdAt: now,
      },
    });

    if (!review.createdAt) {
      throw new Error("New review is missing its submission timestamp");
    }

    const subject: RiskSubject = {
      ...review,
      userCreatedAt: user.createdAt,
      assessmentAt: now,
    };
    const assessment = await evaluateRiskFromDatabase(transaction, subject);
    await persistReviewRisk(transaction, {
      reviewId: review.id,
      assessment,
      assessedAt: now,
      previousStatus: review.status,
      previousHeldFromScore: review.heldFromScore,
    });
    await rescoreRelatedLiveReviews(transaction, {
      subject,
      reasonCodes: assessment.reasonCodes,
      assessedAt: now,
    });

    return {
      id: review.id,
      status: assessment.status,
      heldFromScore: assessment.heldFromScore,
    };
  }, { timeout: 15_000 });
}
