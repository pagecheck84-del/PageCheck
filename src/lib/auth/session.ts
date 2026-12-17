import { cookies } from "next/headers";
import type { PrismaClient, User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { hashOpaqueToken, createOpaqueToken } from "@/lib/auth/crypto";

export const SESSION_COOKIE_NAME = "pagecheck_session";
export const SESSION_IDLE_TIMEOUT_MS = 120 * 60 * 1000;
export const SESSION_ABSOLUTE_TIMEOUT_MS = 30 * 24 * 60 * 60 * 1000;

export type AuthContext = {
  id: string;
  userId: number;
  isRestricted: boolean;
  createdAt: Date;
  lastActivityAt: Date;
  expiresAt: Date;
  user: Pick<User, "id" | "name" | "email" | "role" | "bannedAt">;
};

function sessionTokenFromHeader(cookieHeader: string | null): string | null {
  if (!cookieHeader) {
    return null;
  }

  const prefix = `${SESSION_COOKIE_NAME}=`;
  const value = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);

  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}

export async function createSession(
  userId: number,
  isRestricted: boolean,
  request: Request,
  client: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<{ token: string; expiresAt: Date }> {
  const token = createOpaqueToken();
  const expiresAt = new Date(now.getTime() + SESSION_ABSOLUTE_TIMEOUT_MS);
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ipAddress = forwardedFor && forwardedFor.length <= 45 ? forwardedFor : null;

  await client.authSession.create({
    data: {
      tokenHash: hashOpaqueToken(token),
      userId,
      isRestricted,
      ipAddress,
      userAgent: request.headers.get("user-agent")?.slice(0, 1000) ?? null,
      createdAt: now,
      lastActivityAt: now,
      expiresAt,
    },
  });

  return { token, expiresAt };
}

export async function resolveSession(
  token: string | null,
  client: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<AuthContext | null> {
  if (!token) {
    return null;
  }

  const tokenHash = hashOpaqueToken(token);
  const session = await client.authSession.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!session) {
    return null;
  }

  const idleCutoff = new Date(now.getTime() - SESSION_IDLE_TIMEOUT_MS);
  if (
    session.expiresAt <= now ||
    session.lastActivityAt <= idleCutoff ||
    (session.user.bannedAt !== null && !session.isRestricted)
  ) {
    await client.authSession.deleteMany({ where: { id: session.id } });
    return null;
  }

  let lastActivityAt = session.lastActivityAt;
  if (!session.isRestricted) {
    const touched = await client.authSession.updateMany({
      where: {
        id: session.id,
        tokenHash,
        expiresAt: { gt: now },
        lastActivityAt: { gt: idleCutoff },
      },
      data: { lastActivityAt: now },
    });

    if (touched.count !== 1) {
      return null;
    }

    lastActivityAt = now;
  }

  return {
    id: session.id,
    userId: session.userId,
    isRestricted: session.isRestricted || session.user.bannedAt !== null,
    createdAt: session.createdAt,
    lastActivityAt,
    expiresAt: session.expiresAt,
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      role: session.user.role,
      bannedAt: session.user.bannedAt,
    },
  };
}

export async function getRequestSession(
  request: Request,
  client: PrismaClient = prisma,
): Promise<AuthContext | null> {
  return resolveSession(
    sessionTokenFromHeader(request.headers.get("cookie")),
    client,
  );
}

export async function getCurrentSession(
  client: PrismaClient = prisma,
): Promise<AuthContext | null> {
  const cookieStore = await cookies();
  return resolveSession(
    cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null,
    client,
  );
}

export async function listActiveSessions(
  userId: number,
  currentSessionId: string,
  client: PrismaClient = prisma,
  now: Date = new Date(),
) {
  const idleCutoff = new Date(now.getTime() - SESSION_IDLE_TIMEOUT_MS);

  return client.authSession.findMany({
    where: {
      userId,
      id: { not: currentSessionId },
      expiresAt: { gt: now },
      lastActivityAt: { gt: idleCutoff },
    },
    select: {
      id: true,
      createdAt: true,
      lastActivityAt: true,
      expiresAt: true,
      ipAddress: true,
      userAgent: true,
    },
    orderBy: { lastActivityAt: "desc" },
  });
}

export async function revokeSession(
  userId: number,
  sessionId: string,
  client: PrismaClient = prisma,
): Promise<boolean> {
  const result = await client.authSession.deleteMany({
    where: { id: sessionId, userId },
  });

  return result.count === 1;
}
