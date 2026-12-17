import { prisma } from "@/lib/db";
import { isSupportedPlatform, type SupportedPlatform } from "@/lib/platforms";
import type { NormalizedHandle } from "./handle-normalizer";

export type PublicPageSummary = {
  id: number;
  platform: SupportedPlatform;
  handle: string;
  reviewCount: number;
  averageRating: number | null;
};

type PageSummaryRow = {
  id: number;
  platform: string;
  handle: string;
  review_count: number;
  average_rating: number | null;
};

function mapPageSummary(row: PageSummaryRow): PublicPageSummary {
  if (!isSupportedPlatform(row.platform)) {
    throw new Error("A public page query returned an unsupported platform.");
  }

  return {
    id: row.id,
    platform: row.platform,
    handle: row.handle,
    reviewCount: row.review_count,
    averageRating:
      row.average_rating === null ? null : Number(row.average_rating),
  };
}

export async function getRecentPublicPages(): Promise<PublicPageSummary[]> {
  const rows = await prisma.$queryRaw<PageSummaryRow[]>`
    SELECT
      p.id,
      p.platform::text AS platform,
      p.handle,
      COUNT(r.id)::integer AS review_count,
      (
        SUM(r.rating::numeric * r.score_weight)
          FILTER (WHERE r.held_from_score = false)
        / NULLIF(
          SUM(r.score_weight) FILTER (WHERE r.held_from_score = false),
          0
        )
      )::double precision AS average_rating
    FROM pages p
    JOIN reviews r
      ON r.page_id = p.id
      AND r.status::text = 'published'
    WHERE p.platform::text IN ('instagram', 'telegram')
    GROUP BY p.id, p.platform, p.handle
    ORDER BY MAX(r.created_at) DESC NULLS LAST, p.id DESC
    LIMIT 12
  `;

  return rows.map(mapPageSummary);
}

export async function findPublicPagesByHandle(
  normalized: NormalizedHandle,
): Promise<PublicPageSummary[]> {
  const platform: SupportedPlatform | null = normalized.platform;
  const rows = await prisma.$queryRaw<PageSummaryRow[]>`
    SELECT
      p.id,
      p.platform::text AS platform,
      p.handle,
      COUNT(r.id)::integer AS review_count,
      (
        SUM(r.rating::numeric * r.score_weight)
          FILTER (WHERE r.held_from_score = false)
        / NULLIF(
          SUM(r.score_weight) FILTER (WHERE r.held_from_score = false),
          0
        )
      )::double precision AS average_rating
    FROM pages p
    LEFT JOIN reviews r
      ON r.page_id = p.id
      AND r.status::text = 'published'
    WHERE p.platform::text IN ('instagram', 'telegram')
      AND p.handle_key = ${normalized.handleKey}
      AND (${platform}::text IS NULL OR p.platform::text = ${platform})
    GROUP BY p.id, p.platform, p.handle
    ORDER BY p.platform ASC, p.id ASC
  `;

  return rows.map(mapPageSummary);
}
