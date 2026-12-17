import { ReviewStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { ReviewActionError, lockBuyer } from "@/features/reviews/shared";
import { isSupportedPlatform } from "@/lib/platforms";

const REVIEW_VOTES_PER_HOUR = 30;
const VOTE_WINDOW_MS = 60 * 60 * 1000;
const NEW_VOTER_RISK_AGE_MS = 3 * 24 * 60 * 60 * 1000;
const MINIMUM_VOTES_FOR_SHARE_ALERT = 5;

type VoteCounts = {
  likes: number;
  dislikes: number;
  currentVote: number;
};

export async function mutateReviewVote({
  userId,
  reviewId,
  value,
  remove = false,
  now = new Date(),
}: {
  userId: number;
  reviewId: number;
  value?: 1 | -1;
  remove?: boolean;
  now?: Date;
}): Promise<VoteCounts> {
  return prisma.$transaction(async (transaction) => {
    const user = await lockBuyer(transaction, userId);
    if (
      user.createdAt === null ||
      user.createdAt.getTime() > now.getTime() - 24 * 60 * 60 * 1000
    ) {
      throw new ReviewActionError("vote_account_too_new", 403);
    }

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
      throw new ReviewActionError("review_not_votable", 403);
    }
    if (review.user_id === userId) {
      throw new ReviewActionError("cannot_vote_on_own_review", 403);
    }

    const page = await transaction.page.findUnique({
      where: { id: review.page_id },
      select: { claimedBy: true, platform: true },
    });
    if (!page) {
      throw new Error(`Review ${reviewId} references a missing page`);
    }
    if (!isSupportedPlatform(page.platform)) {
      throw new ReviewActionError("review_not_found", 404);
    }
    if (page.claimedBy === userId) {
      throw new ReviewActionError("claimed_page_owner_cannot_vote", 403);
    }

    const rateLimit = await consumeRateLimit(
      "review-votes",
      String(userId),
      REVIEW_VOTES_PER_HOUR,
      VOTE_WINDOW_MS,
      transaction,
      now,
    );
    if (!rateLimit.allowed) {
      throw new ReviewActionError("review_vote_rate_limit", 429);
    }

    const uniqueKey = {
      review_votes_review_id_user_id_unique: { reviewId, userId },
    };
    if (remove) {
      await transaction.reviewVote.deleteMany({
        where: { reviewId, userId },
      });
    } else {
      if (value !== 1 && value !== -1) {
        throw new ReviewActionError("invalid_vote", 422);
      }
      await transaction.reviewVote.upsert({
        where: uniqueKey,
        create: {
          reviewId,
          userId,
          value,
          voterIsNewAccount:
            user.createdAt.getTime() > now.getTime() - NEW_VOTER_RISK_AGE_MS,
          createdAt: now,
          updatedAt: now,
        },
        update: {
          value,
          voterIsNewAccount:
            user.createdAt.getTime() > now.getTime() - NEW_VOTER_RISK_AGE_MS,
          updatedAt: now,
        },
      });
    }

    const [totalVotes, newAccountVotes, recentDislikes] = await Promise.all([
      transaction.reviewVote.count({ where: { reviewId } }),
      transaction.reviewVote.count({
        where: { reviewId, voterIsNewAccount: true },
      }),
      transaction.reviewVote.count({
        where: {
          reviewId,
          value: -1,
          updatedAt: { gte: new Date(now.getTime() - VOTE_WINDOW_MS) },
        },
      }),
    ]);

    if (totalVotes > 0) {
      const current = await transaction.review.findUniqueOrThrow({
        where: { id: reviewId },
        select: { suspiciousVotesFlaggedAt: true },
      });
      if (
        current.suspiciousVotesFlaggedAt === null &&
        (recentDislikes >= 10 ||
          (totalVotes >= MINIMUM_VOTES_FOR_SHARE_ALERT &&
            newAccountVotes / totalVotes > 0.5))
      ) {
        await transaction.review.update({
          where: { id: reviewId },
          data: { suspiciousVotesFlaggedAt: now },
        });
        await transaction.adminAction.create({
          data: {
            action: "review_suspicious_votes_flagged",
            targetType: "review",
            targetId: reviewId,
            reason: `Suspicious votes: ${recentDislikes >= 10 ? "10+ recent dislikes" : "new-account vote share above 50%"}`,
            createdAt: now,
          },
        });
      }
    }

    const [likes, dislikes, currentVote] = await Promise.all([
      transaction.reviewVote.count({ where: { reviewId, value: 1 } }),
      transaction.reviewVote.count({ where: { reviewId, value: -1 } }),
      transaction.reviewVote.findUnique({
        where: uniqueKey,
        select: { value: true },
      }),
    ]);

    return {
      likes,
      dislikes,
      currentVote: currentVote?.value ?? 0,
    };
  }, { timeout: 15_000 });
}

export function isReviewVoteInput(value: unknown): value is 1 | -1 {
  return value === 1 || value === -1;
}
