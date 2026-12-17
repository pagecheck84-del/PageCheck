import { randomUUID } from "node:crypto";
import { hash as bcryptHash } from "bcryptjs";
import { afterAll, describe, expect, it, vi } from "vitest";
import {
  SupportTicketCategory,
  SupportTicketStatus,
  UserRole,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { hashOpaqueToken, verifyPassword } from "@/lib/auth/crypto";
import { consumeRateLimit, clearRateLimit } from "@/lib/auth/rate-limit";
import {
  createSession,
  listActiveSessions,
  resolveSession,
  SESSION_IDLE_TIMEOUT_MS,
} from "@/lib/auth/session";
import { issueVerificationToken, consumeVerificationToken } from "@/lib/auth/email-tokens";
import { issuePasswordResetToken } from "@/lib/auth/password-reset";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as register } from "@/app/api/auth/register/route";
import { POST as forgotPassword } from "@/app/api/auth/forgot-password/route";
import { POST as verifyEmail } from "@/app/api/auth/verify-email/route";
import { POST as resetPassword } from "@/app/api/auth/reset-password/route";
import { POST as banUser } from "@/app/api/admin/users/[id]/ban/route";
import { POST as unbanUser } from "@/app/api/admin/users/[id]/unban/route";
import { POST as updateProfile } from "@/app/api/auth/profile/route";
import { POST as updatePassword } from "@/app/api/auth/password/route";
import { POST as deleteProfile } from "@/app/api/auth/profile/delete/route";
import { POST as revokeSessionRoute } from "@/app/api/auth/sessions/[id]/revoke/route";
import { markAdminMessagesRead } from "@/lib/support";

const enabled = process.env.RUN_AUTH_DB_INTEGRATION === "1";
const runId = randomUUID();
const emailPrefix = `pagecheck-test-${runId}-`;
const emails = new Set<string>();
const rateLimitIdentities: Array<[string, string]> = [];

function createRequest(
  path: string,
  token?: string,
  fields: Record<string, string> = {},
): Request {
  const url = new URL(path, "https://pagecheck.test");
  const headers = new Headers({
    origin: url.origin,
    "content-type": "application/x-www-form-urlencoded",
  });
  if (token) {
    headers.set("cookie", `pagecheck_session=${token}`);
  }

  return new Request(url, {
    method: "POST",
    headers,
    body: new URLSearchParams(fields),
  });
}

async function createUser(
  role: UserRole = UserRole.buyer,
  overrides: { bannedAt?: Date | null; password?: string } = {},
) {
  const email = `${emailPrefix}${emails.size}@example.test`;
  emails.add(email);
  const password = overrides.password ?? "legacy password for integration";
  const hash = await bcryptHash(password, 4);

  return prisma.user.create({
    data: {
      name: "Integration Test User",
      email,
      password: hash.replace("$2b$", "$2y$"),
      role,
      ...(overrides.bannedAt ? { bannedAt: overrides.bannedAt } : {}),
    },
  });
}

describe.skipIf(!enabled)("authentication database integration", () => {
  afterAll(async () => {
    await clearRateLimit("registration", "unknown");
    await clearRateLimit("login-ip", "unknown");
    await clearRateLimit("password-reset-ip", "unknown");
    for (const [bucket, identity] of rateLimitIdentities) {
      await clearRateLimit(bucket, identity);
    }

    await prisma.passwordResetToken.deleteMany({
      where: { email: { startsWith: emailPrefix } },
    });
    await prisma.adminAction.deleteMany({
      where: {
        targetType: "user",
        targetId: {
          in: await prisma.user.findMany({
            where: { email: { startsWith: emailPrefix } },
            select: { id: true },
          }).then((users) => users.map((user) => user.id)),
        },
      },
    });
    await prisma.user.deleteMany({
      where: { email: { startsWith: emailPrefix } },
    });
    await prisma.$disconnect();
  });

  it("covers registration, Laravel login, verification, reset, profile, sessions, bans, and deletion", async () => {
    const admin = await createUser(UserRole.admin);
    const buyerEmail = `${emailPrefix}registered@example.test`;
    emails.add(buyerEmail);
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const registrationResponse = await register(
      createRequest("/api/auth/register", undefined, {
        name: "Registered User",
        email: buyerEmail,
        password: "a secure integration password",
        password_confirmation: "a secure integration password",
        role: "admin",
      }),
    );
    info.mockRestore();

    expect(registrationResponse.status).toBe(303);
    expect(registrationResponse.headers.get("set-cookie")).toContain("HttpOnly");
    expect(registrationResponse.headers.get("set-cookie")).toContain("Secure");
    expect(registrationResponse.headers.get("set-cookie")).toContain("SameSite=lax");

    const registered = await prisma.user.findUniqueOrThrow({
      where: { email: buyerEmail },
    });
    expect(registered.role).toBe(UserRole.buyer);
    const registrationCookie = registrationResponse.headers.get("set-cookie") ?? "";
    const registrationToken = registrationCookie.match(/pagecheck_session=([^;]+)/)?.[1];
    expect(registrationToken).toBeTruthy();

    const verificationToken = await issueVerificationToken(registered.id);
    const verificationDigest = await prisma.emailVerificationToken.findUniqueOrThrow({
      where: { userId: registered.id },
    });
    expect(verificationDigest.tokenHash).not.toContain(verificationToken);
    const verifyResponse = await verifyEmail(
      createRequest("/api/auth/verify-email", registrationToken, {
        token: verificationToken,
      }),
    );
    expect(verifyResponse.status).toBe(303);
    expect(await consumeVerificationToken(registered.id, verificationToken)).toBe(false);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: registered.id } })).emailVerifiedAt)
      .not.toBeNull();

    const resetMailLog = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const knownForgotResponse = await forgotPassword(
      createRequest("/api/auth/forgot-password", undefined, { email: registered.email }),
    );
    const unknownEmail = `${emailPrefix}unknown@example.test`;
    emails.add(unknownEmail);
    const unknownForgotResponse = await forgotPassword(
      createRequest("/api/auth/forgot-password", undefined, { email: unknownEmail }),
    );
    resetMailLog.mockRestore();
    expect(knownForgotResponse.status).toBe(303);
    expect(unknownForgotResponse.status).toBe(303);
    expect(knownForgotResponse.headers.get("location")).toBe(
      unknownForgotResponse.headers.get("location"),
    );

    const legacyUser = await createUser();
    const missingEmail = `${emailPrefix}missing-login@example.test`;
    emails.add(missingEmail);
    rateLimitIdentities.push(["login-account", missingEmail]);
    rateLimitIdentities.push(["login-account", legacyUser.email]);
    const unknownLoginResponse = await login(
      createRequest("/api/auth/login", undefined, {
        email: missingEmail,
        password: "wrong password",
      }),
    );
    const wrongPasswordResponse = await login(
      createRequest("/api/auth/login", undefined, {
        email: legacyUser.email,
        password: "wrong password",
      }),
    );
    expect(unknownLoginResponse.status).toBe(303);
    expect(unknownLoginResponse.headers.get("location")).toBe(
      wrongPasswordResponse.headers.get("location"),
    );

    const loginResponse = await login(
      createRequest("/api/auth/login", undefined, {
        email: legacyUser.email,
        password: "legacy password for integration",
        redirectTo: "/my-reviews",
      }),
    );
    expect(loginResponse.status).toBe(303);
    expect(loginResponse.headers.get("location")).toBe(
      "https://pagecheck.test/",
    );
    const loginCookie = loginResponse.headers.get("set-cookie") ?? "";
    const loginToken = loginCookie.match(/pagecheck_session=([^;]+)/)?.[1];
    expect(loginToken).toBeTruthy();
    expect(await verifyPassword("legacy password for integration", legacyUser.password)).toBe(true);

    const currentSession = await resolveSession(loginToken ?? null);
    expect(currentSession?.userId).toBe(legacyUser.id);
    const seller = await createUser(UserRole.seller);
    const bannedBuyer = await createUser(UserRole.buyer, {
      bannedAt: new Date(),
    });

    for (const user of [admin, seller]) {
      rateLimitIdentities.push(["login-account", user.email]);
      const roleLoginResponse = await login(
        createRequest("/api/auth/login", undefined, {
          email: user.email,
          password: "legacy password for integration",
        }),
      );
      expect(roleLoginResponse.headers.get("location")).toBe(
        "https://pagecheck.test/",
      );
    }

    rateLimitIdentities.push(["login-account", bannedBuyer.email]);
    const bannedLoginResponse = await login(
      createRequest("/api/auth/login", undefined, {
        email: bannedBuyer.email,
        password: "legacy password for integration",
      }),
    );
    expect(bannedLoginResponse.headers.get("location")).toBe(
      "https://pagecheck.test/support",
    );
    const secondSession = await createSession(legacyUser.id, false, new Request("https://pagecheck.test"));
    expect(await listActiveSessions(legacyUser.id, currentSession?.id ?? "")).toHaveLength(1);

    const revokeResponse = await revokeSessionRoute(
      createRequest(`/api/auth/sessions/${secondSession.token}`, loginToken),
      { params: Promise.resolve({ id: (await resolveSession(secondSession.token))?.id ?? "" }) },
    );
    expect(revokeResponse.status).toBe(303);
    expect(await resolveSession(secondSession.token)).toBeNull();

    const staleSession = await createSession(
      legacyUser.id,
      false,
      new Request("https://pagecheck.test"),
      prisma,
      new Date(Date.now() - SESSION_IDLE_TIMEOUT_MS - 1),
    );
    expect(
      await resolveSession(
        staleSession.token,
        prisma,
        new Date(Date.now() + 1),
      ),
    ).toBeNull();

    const profileMailLog = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const profileResponse = await updateProfile(
      createRequest("/api/auth/profile", loginToken, {
        name: "Updated Name",
        email: `${emailPrefix}updated@example.test`,
      }),
    );
    profileMailLog.mockRestore();
    expect(profileResponse.status).toBe(303);
    const updatedUser = await prisma.user.findUniqueOrThrow({
      where: { id: legacyUser.id },
    });
    expect(updatedUser.name).toBe("Updated Name");
    expect(updatedUser.emailVerifiedAt).toBeNull();

    const otherSession = await createSession(
      legacyUser.id,
      false,
      new Request("https://pagecheck.test"),
    );
    const passwordResponse = await updatePassword(
      createRequest("/api/auth/password", loginToken, {
        current_password: "legacy password for integration",
        password: "new integration password",
        password_confirmation: "new integration password",
      }),
    );
    expect(passwordResponse.status).toBe(303);
    expect(await resolveSession(loginToken ?? null)).not.toBeNull();
    expect(await resolveSession(otherSession.token)).toBeNull();
    expect(
      await verifyPassword(
        "new integration password",
        (await prisma.user.findUniqueOrThrow({ where: { id: legacyUser.id } })).password,
      ),
    ).toBe(true);

    const resetUser = await createUser();
    const resetToken = await issuePasswordResetToken(resetUser.email);
    const resetSession = await createSession(
      resetUser.id,
      false,
      new Request("https://pagecheck.test"),
    );
    const resetResponse = await resetPassword(
      createRequest("/api/auth/reset-password", undefined, {
        email: resetUser.email,
        token: resetToken,
        password: "reset integration password",
        password_confirmation: "reset integration password",
      }),
    );
    expect(resetResponse.status).toBe(303);
    expect(await resolveSession(resetSession.token)).toBeNull();

    const rateIdentity = `${runId}-concurrent`;
    rateLimitIdentities.push(["phase2-test", rateIdentity]);
    const rateResults = await Promise.all(
      Array.from({ length: 8 }, () =>
        consumeRateLimit("phase2-test", rateIdentity, 4, 60_000),
      ),
    );
    expect(rateResults.filter((result) => result.allowed)).toHaveLength(4);

    const banTarget = await createUser(UserRole.seller);
    const adminSession = await createSession(
      admin.id,
      false,
      new Request("https://pagecheck.test"),
    );
    const banResponse = await banUser(
      createRequest(`/api/admin/users/${banTarget.id}/ban`, adminSession.token, {
        reason: "Integration test ban",
      }),
      { params: Promise.resolve({ id: String(banTarget.id) }) },
    );
    expect(banResponse.status).toBe(303);
    expect(await prisma.authSession.count({ where: { userId: banTarget.id } })).toBe(0);
    expect(
      await prisma.adminAction.findFirst({
        where: {
          adminId: admin.id,
          targetType: "user",
          targetId: banTarget.id,
          action: "user_banned",
        },
      }),
    ).not.toBeNull();

    const restrictedLogin = await login(
      createRequest("/api/auth/login", undefined, {
        email: banTarget.email,
        password: "legacy password for integration",
      }),
    );
    const restrictedToken = restrictedLogin.headers
      .get("set-cookie")
      ?.match(/pagecheck_session=([^;]+)/)?.[1];
    expect(restrictedToken).toBeTruthy();
    const restrictedSessionBefore = await prisma.authSession.findUniqueOrThrow({
      where: { tokenHash: hashOpaqueToken(restrictedToken ?? "") },
      select: { lastActivityAt: true },
    });
    const restrictedContext = await resolveSession(restrictedToken ?? null);
    const restrictedSessionAfter = await prisma.authSession.findUniqueOrThrow({
      where: { tokenHash: hashOpaqueToken(restrictedToken ?? "") },
      select: { lastActivityAt: true },
    });
    expect(restrictedContext?.isRestricted).toBe(true);
    expect(restrictedSessionAfter.lastActivityAt).toEqual(
      restrictedSessionBefore.lastActivityAt,
    );
    const deniedProfile = await updateProfile(
      createRequest("/api/auth/profile", restrictedToken, {
        name: "Blocked",
        email: banTarget.email,
      }),
    );
    expect(deniedProfile.status).toBe(403);

    const unbanResponse = await unbanUser(
      createRequest(`/api/admin/users/${banTarget.id}/unban`, adminSession.token, {
        reason: "Integration test unban",
      }),
      { params: Promise.resolve({ id: String(banTarget.id) }) },
    );
    expect(unbanResponse.status).toBe(303);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: banTarget.id } })).bannedAt)
      .toBeNull();

    const supportTicket = await prisma.supportTicket.create({
      data: {
        userId: banTarget.id,
        subject: "Restricted support access",
        category: SupportTicketCategory.general,
        status: SupportTicketStatus.open,
        lastMessageAt: new Date(),
      },
    });
    const supportMessage = await prisma.supportMessage.create({
      data: {
        ticketId: supportTicket.id,
        senderId: admin.id,
        body: "Read marker test",
        isAdmin: true,
      },
    });
    await markAdminMessagesRead(supportTicket.id, true);
    expect(
      (await prisma.supportMessage.findUniqueOrThrow({ where: { id: supportMessage.id } })).readAt,
    ).toBeNull();
    await markAdminMessagesRead(supportTicket.id, false);
    expect(
      (await prisma.supportMessage.findUniqueOrThrow({ where: { id: supportMessage.id } })).readAt,
    ).not.toBeNull();

    const deletionUser = await createUser();
    const deletionSession = await createSession(
      deletionUser.id,
      false,
      new Request("https://pagecheck.test"),
    );
    const audit = await prisma.adminAction.create({
      data: {
        adminId: admin.id,
        action: "test_audit",
        targetType: "user",
        targetId: deletionUser.id,
        reason: "Should remain after account deletion",
      },
    });
    const deleteResponse = await deleteProfile(
      createRequest("/api/auth/profile/delete", deletionSession.token, {
        password: "legacy password for integration",
      }),
    );
    expect(deleteResponse.status).toBe(303);
    expect(await resolveSession(deletionSession.token)).toBeNull();
    expect(await prisma.adminAction.findUnique({ where: { id: audit.id } })).not.toBeNull();
    await prisma.adminAction.delete({ where: { id: audit.id } });

    const expiredLimit = await consumeRateLimit(
      "phase2-test",
      `${runId}-expiry`,
      1,
      60_000,
      prisma,
      new Date(Date.now() - 120_000),
    );
    expect(expiredLimit.allowed).toBe(true);
    await clearRateLimit("phase2-test", `${runId}-expiry`);
  }, 120_000);
});
