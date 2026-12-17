import { Prisma, type PrismaClient } from "@prisma/client";
import { hashPassword, createOpaqueToken, hashOpaqueToken } from "@/lib/auth/crypto";
import { prisma } from "@/lib/db";
import { normalizeSellerHandle } from "@/lib/auth/handles";
import type { SupportedPlatform } from "@/lib/platforms";
import { createClaimVerification } from "@/features/claims/code";

export const EMAIL_VERIFICATION_TTL_MS = 60 * 60 * 1000;

export type RegistrationInput = {
  name: string;
  email: string;
  password: string;
  role: "buyer" | "seller";
  platform?: SupportedPlatform;
  handle?: string;
};

export type RegistrationResult = {
  user: {
    id: number;
    name: string;
    email: string;
    role: "buyer" | "seller" | "admin";
  };
  verificationToken: string;
};

export class RegistrationError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "RegistrationError";
  }
}

export async function registerUser(
  input: RegistrationInput,
  client: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<RegistrationResult> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const passwordHash = await hashPassword(input.password);
  const verificationToken = createOpaqueToken();
  const tokenHash = hashOpaqueToken(verificationToken);
  const expiresAt = new Date(now.getTime() + EMAIL_VERIFICATION_TTL_MS);

  let sellerHandle: ReturnType<typeof normalizeSellerHandle> | null = null;
  let claimVerification: ReturnType<typeof createClaimVerification> | null = null;
  if (input.role === "seller") {
    if (!input.platform || !input.handle) {
      throw new RegistrationError("Seller platform and handle are required", 400);
    }

    sellerHandle = normalizeSellerHandle(input.handle, input.platform);
    if (!sellerHandle.ok) {
      throw new RegistrationError(sellerHandle.error, 400);
    }
    claimVerification = createClaimVerification(now);
  }

  try {
    const user = await client.$transaction(async (transaction) => {
      if (sellerHandle) {
        await transaction.$queryRaw<{ lock: string }[]>`
          SELECT pg_advisory_xact_lock(
            hashtext(${`${sellerHandle.platform}:${sellerHandle.handleKey}`}::text)
          )::text AS "lock"
        `;

        const [claim, page] = await Promise.all([
          transaction.pageClaim.findFirst({
            where: {
              platform: sellerHandle.platform,
              handleKey: sellerHandle.handleKey,
              status: { in: ["pending", "approved"] },
            },
            select: { id: true },
          }),
          transaction.page.findFirst({
            where: {
              platform: sellerHandle.platform,
              handleKey: sellerHandle.handleKey,
              claimedBy: { not: null },
            },
            select: { id: true },
          }),
        ]);

        if (claim || page) {
          throw new RegistrationError("handle_unavailable", 409);
        }
      }

      const createdUser = await transaction.user.create({
        data: {
          name,
          email,
          password: passwordHash,
          role: input.role === "seller" ? "seller" : "buyer",
          createdAt: now,
          updatedAt: now,
        },
        select: { id: true, name: true, email: true, role: true },
      });

      if (sellerHandle && claimVerification) {
        await transaction.pageClaim.create({
          data: {
            userId: createdUser.id,
            platform: sellerHandle.platform,
            handle: sellerHandle.handle,
            handleKey: sellerHandle.handleKey,
            status: "pending",
            verificationCode: claimVerification.code,
            verificationCodeExpiresAt: claimVerification.expiresAt,
            createdAt: now,
            updatedAt: now,
          },
        });
      }

      await transaction.emailVerificationToken.create({
        data: {
          userId: createdUser.id,
          tokenHash,
          createdAt: now,
          expiresAt,
        },
      });

      return createdUser;
    });

    return { user, verificationToken };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const target = Array.isArray(error.meta?.target)
        ? error.meta.target.join(",")
        : String(error.meta?.target ?? "");
      if (
        target.includes("page_claims_one_active_platform_handle_unique") ||
        (target.includes("platform") && target.includes("handle_key"))
      ) {
        throw new RegistrationError("handle_unavailable", 409);
      }
      if (target.includes("email")) {
        throw new RegistrationError("email_unavailable", 409);
      }
    }
    throw error;
  }
}
