import { prisma } from "@/lib/db";
import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { ReviewActionError } from "@/features/reviews/shared";

export async function toggleReplyReaction({
  userId,
  replyId,
  value,
  now = new Date(),
}: {
  userId: number;
  replyId: number;
  value: 1 | -1;
  now?: Date;
}) {
  return prisma.$transaction(async (transaction) => {
    const rateLimit = await consumeRateLimit(
      "reply-reactions",
      String(userId),
      30,
      60 * 60 * 1000,
      transaction,
      now,
    );
    if (!rateLimit.allowed) {
      throw new ReviewActionError("reply_reaction_rate_limit", 429);
    }

    const [reply] = await transaction.$queryRaw<
      { id: number; status: string }[]
    >`
      SELECT "id", "status"
      FROM "review_replies"
      WHERE "id" = ${replyId}
      FOR UPDATE
    `;
    if (!reply) {
      throw new ReviewActionError("reply_not_found", 404);
    }
    if (reply.status !== "published") {
      throw new ReviewActionError("reply_not_reactable", 403);
    }

    const key = {
      review_reply_votes_reply_id_user_id_unique: {
        reviewReplyId: replyId,
        userId,
      },
    };
    const existing = await transaction.reviewReplyVote.findUnique({
      where: key,
      select: { value: true },
    });

    if (existing?.value === value) {
      await transaction.reviewReplyVote.delete({ where: key });
    } else {
      await transaction.reviewReplyVote.upsert({
        where: key,
        create: {
          reviewReplyId: replyId,
          userId,
          value,
          createdAt: now,
          updatedAt: now,
        },
        update: { value, updatedAt: now },
      });
    }

    const [likes, dislikes, current] = await Promise.all([
      transaction.reviewReplyVote.count({
        where: { reviewReplyId: replyId, value: 1 },
      }),
      transaction.reviewReplyVote.count({
        where: { reviewReplyId: replyId, value: -1 },
      }),
      transaction.reviewReplyVote.findUnique({
        where: key,
        select: { value: true },
      }),
    ]);

    return {
      likes,
      dislikes,
      currentVote: current?.value ?? 0,
    };
  }, { timeout: 15_000 });
}
