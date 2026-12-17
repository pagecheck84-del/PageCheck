import { UserRole } from "@prisma/client";

const REVIEW_VOTE_NEW_ACCOUNT_AGE_MS = 24 * 60 * 60 * 1000;

export type VoteViewer = {
  id: number;
  role: UserRole;
  createdAt: Date | null;
};

export function canVoteOnPageReviews(
  viewer: VoteViewer | null,
  claimedBy: number | null,
  now: Date = new Date(),
): boolean {
  return (
    viewer !== null &&
    viewer.role === UserRole.buyer &&
    viewer.createdAt !== null &&
    viewer.createdAt.getTime() <=
      now.getTime() - REVIEW_VOTE_NEW_ACCOUNT_AGE_MS &&
    claimedBy !== viewer.id
  );
}
