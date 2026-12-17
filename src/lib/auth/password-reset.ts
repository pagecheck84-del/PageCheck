import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { equalSha256Hashes, hashOpaqueToken } from "@/lib/auth/crypto";
import { prisma } from "@/lib/db";

export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
export const PASSWORD_RESET_EMAIL_COOLDOWN_MS = 60 * 1000;

export async function issuePasswordResetToken(
  email: string,
  client: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<string> {
  const token = Buffer.from(randomBytes(32)).toString("base64url");
  await client.passwordResetToken.upsert({
    where: { email },
    create: {
      email,
      token: hashOpaqueToken(token),
      createdAt: now,
    },
    update: {
      token: hashOpaqueToken(token),
      createdAt: now,
    },
  });

  return token;
}

export async function revokePasswordResetToken(
  email: string,
  token: string,
  client: PrismaClient = prisma,
): Promise<void> {
  await client.passwordResetToken.deleteMany({
    where: { email, token: hashOpaqueToken(token) },
  });
}

export async function consumePasswordResetToken(
  email: string,
  token: string,
  passwordHash: string,
  client: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<boolean> {
  return client.$transaction(async (transaction) => {
    const stored = await transaction.passwordResetToken.findUnique({
      where: { email },
    });

    if (
      !stored?.createdAt ||
      stored.createdAt.getTime() + PASSWORD_RESET_TTL_MS <= now.getTime() ||
      !equalSha256Hashes(stored.token, hashOpaqueToken(token))
    ) {
      return false;
    }

    const deleted = await transaction.passwordResetToken.deleteMany({
      where: {
        email,
        token: stored.token,
        createdAt: stored.createdAt,
      },
    });
    if (deleted.count !== 1) {
      return false;
    }

    const user = await transaction.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (!user) {
      return false;
    }

    await transaction.user.update({
      where: { id: user.id },
      data: {
        password: passwordHash,
        rememberToken: randomBytes(30).toString("base64url"),
      },
    });
    await transaction.authSession.deleteMany({ where: { userId: user.id } });

    return true;
  });
}
