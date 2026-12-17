import { cache } from "react";
import { Prisma, UserRole } from "@prisma/client";
import type { ReviewOutcome } from "@prisma/client";
import { prisma } from "@/lib/db";
import { isSupportedPlatform, type SupportedPlatform } from "@/lib/platforms";
import {
  HandleInputError,
  normalizeHandle,
} from "@/lib/pages/handle-normalizer";

export const PUBLIC_REVIEWS_PER_PAGE = 10;

export type PublicPage = {
  id: number;
  platform: SupportedPlatform;
  handle: string;
  claimedBy: number | null;
};

export type PublicPageStats = {
  reviewCount: number;
  heldReviewCount: number;
  averageRating: number | null;
  asExpectedPercent: number;
  problemPercent: number;
};

export type ReviewSort = "newest" | "helpful";

export type PublicReview = {
  id: number;
  reviewerId: number;
  reviewerName: string;
  rating: number;
  outcome: ReviewOutcome;
  body: string;
  proofVerified: boolean;
  editedAt: Date | null;
  likesCount: number;
  dislikesCount: number;
  currentVote: number;
  reply: {
    id: number;
    body: string;
    authorName: string;
    likesCount: number;
    dislikesCount: number;
    currentVote: number;
  } | null;
};

type PageStatsRow = {
  review_count: number;
  held_review_count: number;
  total_score_weight: unknown;
  as_expected_score_weight: unknown;
  average_rating: number | null;
};

type ReviewIdRow = { id: number };

type ReviewDetailsRow = {
  id: number;
  reviewer_id: number;
  reviewer_name: string;
  rating: number;
  outcome: ReviewOutcome;
  body: string;
  proof_verified_at: Date | null;
  edited_at: Date | null;
  likes_count: number;
  dislikes_count: number;
  current_vote: number | null;
  reply_body: string | null;
  reply_id: number | null;
  reply_author_name: string | null;
  reply_likes_count: number;
  reply_dislikes_count: number;
  current_reply_vote: number | null;
};

function requireSupportedPlatform(platform: string): SupportedPlatform {
  if (platform === "instagram" || platform === "telegram") {
    return platform;
  }
  throw new Error("A public page lookup returned an unsupported platform.");
}

export const findPublicPageByHandle = cache(
  async (
    platformInput: string,
    handleInput: string,
  ): Promise<PublicPage | null> => {
    if (!isSupportedPlatform(platformInput)) {
      return null;
    }

    let normalized;
    try {
      normalized = normalizeHandle(handleInput, platformInput);
    } catch (error) {
      if (error instanceof HandleInputError) {
        return null;
      }
      throw error;
    }
    if (!normalized) {
      return null;
    }

    const page = await prisma.page.findFirst({
      where: {
        platform: platformInput,
        handleKey: normalized.handleKey,
      },
      select: {
        id: true,
        platform: true,
        handle: true,
        claimedBy: true,
      },
    });
    if (!page) {
      return null;
    }
    return { ...page, platform: requireSupportedPlatform(page.platform) };
  },
);

export const getPublicPageStats = cache(
  async (pageId: number): Promise<PublicPageStats> => {
    const [row] = await prisma.$queryRaw<PageStatsRow[]>`
      SELECT
        COUNT(*) FILTER (
          WHERE status::text = 'published'
        )::integer AS review_count,
        COUNT(*) FILTER (
          WHERE status::text = 'published' AND held_from_score = true
        )::integer AS held_review_count,
        SUM(score_weight) FILTER (
          WHERE status::text = 'published' AND held_from_score = false
        ) AS total_score_weight,
        SUM(score_weight) FILTER (
          WHERE status::text = 'published'
            AND held_from_score = false
            AND outcome::text = 'as_expected'
        ) AS as_expected_score_weight,
        (
          SUM(rating::numeric * score_weight) FILTER (
            WHERE status::text = 'published' AND held_from_score = false
          )
          / NULLIF(
            SUM(score_weight) FILTER (
              WHERE status::text = 'published' AND held_from_score = false
            ),
            0
          )
        )::double precision AS average_rating
      FROM reviews
      WHERE page_id = ${pageId}
    `;

    const totalWeight = Number(row.total_score_weight ?? 0);
    const asExpectedWeight = Number(row.as_expected_score_weight ?? 0);
    const asExpectedPercent =
      totalWeight === 0
        ? 0
        : Math.round((asExpectedWeight / totalWeight) * 100);

    return {
      reviewCount: row.review_count,
      heldReviewCount: row.held_review_count,
      averageRating: row.average_rating,
      asExpectedPercent,
      problemPercent: totalWeight === 0 ? 0 : 100 - asExpectedPercent,
    };
  },
);

export async function getPublicReviews(
  pageId: number,
  sort: ReviewSort,
  pageNumber: number,
  viewerId: number | null,
): Promise<PublicReview[]> {
  const skip = (pageNumber - 1) * PUBLIC_REVIEWS_PER_PAGE;
  let reviewIds: number[];

  if (sort === "helpful") {
    const rows = await prisma.$queryRaw<ReviewIdRow[]>`
      SELECT r.id
      FROM reviews r
      LEFT JOIN review_votes v ON v.review_id = r.id
      WHERE r.page_id = ${pageId}
        AND r.status::text = 'published'
      GROUP BY r.id, r.created_at
      ORDER BY
        COALESCE(SUM(v.value), 0) DESC,
        r.created_at DESC NULLS LAST,
        r.id DESC
      LIMIT ${PUBLIC_REVIEWS_PER_PAGE}
      OFFSET ${skip}
    `;
    reviewIds = rows.map((row) => row.id);
  } else {
    const rows = await prisma.review.findMany({
      where: { pageId, status: "published" },
      orderBy: [
        { createdAt: { sort: "desc", nulls: "last" } },
        { id: "desc" },
      ],
      skip,
      take: PUBLIC_REVIEWS_PER_PAGE,
      select: { id: true },
    });
    reviewIds = rows.map((row) => row.id);
  }

  if (reviewIds.length === 0) {
    return [];
  }

  const ids = Prisma.join(reviewIds);
  const rows = await prisma.$queryRaw<ReviewDetailsRow[]>(Prisma.sql`
    SELECT
      r.id,
      r.user_id AS reviewer_id,
      reviewer.name AS reviewer_name,
      r.rating,
      r.outcome::text AS outcome,
      r.body,
      r.proof_verified_at,
      r.edited_at,
      review_votes.likes_count,
      review_votes.dislikes_count,
      review_votes.current_vote,
      reply.body AS reply_body,
      reply.id AS reply_id,
      reply_author.name AS reply_author_name,
      reply_votes.likes_count AS reply_likes_count,
      reply_votes.dislikes_count AS reply_dislikes_count,
      reply_votes.current_vote AS current_reply_vote
    FROM reviews r
    JOIN users reviewer ON reviewer.id = r.user_id
    LEFT JOIN review_replies reply
      ON reply.review_id = r.id
      AND reply.status = 'published'
    LEFT JOIN users reply_author ON reply_author.id = reply.user_id
    LEFT JOIN LATERAL (
      SELECT
        COUNT(*) FILTER (WHERE value = 1)::integer AS likes_count,
        COUNT(*) FILTER (WHERE value = -1)::integer AS dislikes_count,
        MAX(value) FILTER (
          WHERE user_id = COALESCE(${viewerId}, -1)
        ) AS current_vote
      FROM review_votes
      WHERE review_id = r.id
    ) review_votes ON true
    LEFT JOIN LATERAL (
      SELECT
        COUNT(*) FILTER (WHERE value = 1)::integer AS likes_count,
        COUNT(*) FILTER (WHERE value = -1)::integer AS dislikes_count,
        MAX(value) FILTER (
          WHERE user_id = COALESCE(${viewerId}, -1)
        ) AS current_vote
      FROM review_reply_votes
      WHERE review_reply_id = reply.id
    ) reply_votes ON true
    WHERE r.id IN (${ids})
      AND r.status::text = 'published'
  `);

  const detailsById = new Map(rows.map((row) => [row.id, row]));

  return reviewIds.flatMap((id) => {
    const row = detailsById.get(id);
    if (!row) {
      return [];
    }

    return [{
      id: row.id,
      reviewerId: row.reviewer_id,
      reviewerName: row.reviewer_name,
      rating: row.rating,
      outcome: row.outcome,
      body: row.body,
      proofVerified: row.proof_verified_at !== null,
      editedAt: row.edited_at,
      likesCount: row.likes_count,
      dislikesCount: row.dislikes_count,
      currentVote: row.current_vote ?? 0,
      reply:
        row.reply_body === null ||
        row.reply_id === null ||
        row.reply_author_name === null
          ? null
          : {
                id: row.reply_id,
              body: row.reply_body,
              authorName: row.reply_author_name,
              likesCount: row.reply_likes_count,
              dislikesCount: row.reply_dislikes_count,
              currentVote: row.current_reply_vote ?? 0,
            },
    }];
  });
}

export function canSubmitReports(role: UserRole | null): boolean {
  return role === UserRole.buyer;
}
