import type { Prisma } from "@prisma/client";

export class ReviewActionError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
    this.name = "ReviewActionError";
  }
}

export async function lockBuyer(
  transaction: Prisma.TransactionClient,
  userId: number,
): Promise<{ createdAt: Date | null }> {
  const [user] = await transaction.$queryRaw<
    { created_at: Date | null; role: string; banned_at: Date | null }[]
  >`
    SELECT "created_at", "role"::text AS role, "banned_at"
    FROM "users"
    WHERE "id" = ${userId}
    FOR UPDATE
  `;

  if (!user) {
    throw new ReviewActionError("authentication_required", 401);
  }
  if (user.role !== "buyer" || user.banned_at !== null) {
    throw new ReviewActionError("forbidden", 403);
  }

  return { createdAt: user.created_at };
}

export function startOfUtcDay(now: Date): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}
