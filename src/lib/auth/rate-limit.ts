import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";

type RateLimitRecord = {
  hits: number;
  expires_at: Date;
};

export type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
};

export async function consumeRateLimit(
  bucket: string,
  identity: string,
  limit: number,
  windowMs: number,
  client: PrismaClient | Prisma.TransactionClient = prisma,
  now: Date = new Date(),
): Promise<RateLimitResult> {
  const keyHash = createHash("sha256")
    .update(`${bucket}\u0000${identity}`)
    .digest("hex");
  const windowStartedAt = new Date(now.getTime() - windowMs);
  const nextExpiry = new Date(now.getTime() + windowMs);

  const [record] = await client.$queryRaw<RateLimitRecord[]>`
    WITH expired_windows AS (
      DELETE FROM "rate_limit_windows"
      WHERE "expires_at" <= ${now}
        AND "key_hash" <> ${keyHash}
      RETURNING "key_hash"
    )
    INSERT INTO "rate_limit_windows" (
      "key_hash",
      "hits",
      "window_started_at",
      "expires_at"
    )
    VALUES (${keyHash}, 1, ${now}, ${nextExpiry})
    ON CONFLICT ("key_hash") DO UPDATE SET
      "hits" = CASE
        WHEN "rate_limit_windows"."window_started_at" <= ${windowStartedAt}
          THEN 1
        ELSE "rate_limit_windows"."hits" + 1
      END,
      "window_started_at" = CASE
        WHEN "rate_limit_windows"."window_started_at" <= ${windowStartedAt}
          THEN ${now}
        ELSE "rate_limit_windows"."window_started_at"
      END,
      "expires_at" = CASE
        WHEN "rate_limit_windows"."window_started_at" <= ${windowStartedAt}
          THEN ${nextExpiry}
        ELSE "rate_limit_windows"."expires_at"
      END
    RETURNING "hits", "expires_at"
  `;

  if (!record) {
    throw new Error("Rate limit update returned no row");
  }

  return {
    allowed: record.hits <= limit,
    retryAfterSeconds: Math.max(
      1,
      Math.ceil((record.expires_at.getTime() - now.getTime()) / 1000),
    ),
  };
}

export async function clearRateLimit(
  bucket: string,
  identity: string,
  client: PrismaClient = prisma,
): Promise<void> {
  const keyHash = createHash("sha256")
    .update(`${bucket}\u0000${identity}`)
    .digest("hex");

  await client.rateLimitWindow.deleteMany({ where: { keyHash } });
}
