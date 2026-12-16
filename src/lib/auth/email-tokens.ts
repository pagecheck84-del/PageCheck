import type { PrismaClient } from "@prisma/client";
import { createOpaqueToken, equalSha256Hashes, hashOpaqueToken } from "@/lib/auth/crypto";
import { prisma } from "@/lib/db";
import { EMAIL_VERIFICATION_TTL_MS } from "@/lib/auth/registration";

export async function issueVerificationToken(
  userId: number,
  client: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<string> {
  const token = createOpaqueToken();

  await client.emailVerificationToken.upsert({
    where: { userId },
    create: {
      userId,
      tokenHash: hashOpaqueToken(token),
      createdAt: now,
      expiresAt: new Date(now.getTime() + EMAIL_VERIFICATION_TTL_MS),
    },
    update: {
      tokenHash: hashOpaqueToken(token),
      createdAt: now,
      expiresAt: new Date(now.getTime() + EMAIL_VERIFICATION_TTL_MS),
    },
  });

  return token;
}

export async function consumeVerificationToken(
  userId: number,
  token: string,
  client: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<boolean> {
  return client.$transaction(async (transaction) => {
    const existing = await transaction.emailVerificationToken.findUnique({
      where: { userId },
    });

    if (
      !existing ||
      existing.expiresAt <= now ||
      !equalSha256Hashes(existing.tokenHash, hashOpaqueToken(token))
    ) {
      return false;
    }

    const consumed = await transaction.emailVerificationToken.deleteMany({
      where: {
        id: existing.id,
        tokenHash: existing.tokenHash,
        expiresAt: { gt: now },
      },
    });

    if (consumed.count !== 1) {
      return false;
    }

    await transaction.user.updateMany({
      where: { id: userId },
      data: { emailVerifiedAt: now },
    });

    return true;
  });
}
