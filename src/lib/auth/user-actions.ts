import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { createOpaqueToken, hashOpaqueToken, hashPassword } from "@/lib/auth/crypto";
import { EMAIL_VERIFICATION_TTL_MS } from "@/lib/auth/registration";
import { prisma } from "@/lib/db";

export type ProfileUpdate = {
  name: string;
  email: string;
};

export async function updateUserProfile(
  userId: number,
  input: ProfileUpdate,
  client: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<{ emailChanged: boolean; verificationToken: string | null }> {
  const currentUser = await client.user.findUniqueOrThrow({
    where: { id: userId },
    select: { email: true },
  });
  const emailChanged = currentUser.email !== input.email;
  const verificationToken = emailChanged ? createOpaqueToken() : null;

  await client.$transaction(async (transaction) => {
    await transaction.user.update({
      where: { id: userId },
      data: {
        name: input.name,
        email: input.email,
        ...(emailChanged ? { emailVerifiedAt: null } : {}),
      },
    });

    if (emailChanged && verificationToken) {
      await transaction.emailVerificationToken.upsert({
        where: { userId },
        create: {
          userId,
          tokenHash: hashOpaqueToken(verificationToken),
          createdAt: now,
          expiresAt: new Date(now.getTime() + EMAIL_VERIFICATION_TTL_MS),
        },
        update: {
          tokenHash: hashOpaqueToken(verificationToken),
          createdAt: now,
          expiresAt: new Date(now.getTime() + EMAIL_VERIFICATION_TTL_MS),
        },
      });
    }
  });

  return { emailChanged, verificationToken };
}

export async function changeUserPassword(
  userId: number,
  currentSessionId: string,
  newPassword: string,
  client: PrismaClient = prisma,
): Promise<void> {
  const newPasswordHash = await hashPassword(newPassword);

  await client.$transaction(async (transaction) => {
    await transaction.user.update({
      where: { id: userId },
      data: { password: newPasswordHash },
    });
    await transaction.authSession.deleteMany({
      where: { userId, id: { not: currentSessionId } },
    });
  });
}

export async function deleteUserAccount(
  userId: number,
  client: PrismaClient = prisma,
): Promise<void> {
  await client.user.delete({ where: { id: userId } });
}

export function rotateRememberToken(): string {
  return randomBytes(45).toString("base64url");
}
