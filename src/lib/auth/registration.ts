import { Prisma, type PrismaClient } from "@prisma/client";
import { hashPassword, createOpaqueToken, hashOpaqueToken } from "@/lib/auth/crypto";
import { prisma } from "@/lib/db";
import { normalizeSellerHandle } from "@/lib/auth/handles";
import type { SupportedPlatform } from "@/lib/platforms";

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
  if (input.role === "seller") {
    if (!input.platform || !input.handle) {
      throw new RegistrationError("Seller platform and handle are required", 400);
    }

    sellerHandle = normalizeSellerHandle(input.handle, input.platform);
    if (!sellerHandle.ok) {
      throw new RegistrationError(sellerHandle.error, 400);
    }
  }

  try {
    const user = await client.$transaction(async (transaction) => {
      if (sellerHandle) {
        await transaction.$queryRaw`
          SELECT pg_advisory_xact_lock(hashtext(${`${sellerHandle.platform}:${sellerHandle.handleKey}`}::text))
        `;

        const [claim, page] = await Promise.all([
          transaction.pageClaim.findFirst({
            where: {
              platform: sellerHandle.platform,
              handleKey: sellerHandle.handleKey,
              status: "pending",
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
        },
        select: { id: true, name: true, email: true, role: true },
      });

      if (sellerHandle) {
        await transaction.pageClaim.create({
          data: {
            userId: createdUser.id,
            platform: sellerHandle.platform,
            handle: sellerHandle.handle,
            handleKey: sellerHandle.handleKey,
            status: "pending",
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
      throw new RegistrationError("email_unavailable", 409);
    }
    throw error;
  }
}
