import { randomUUID } from "node:crypto";
import {
  Platform,
  ReviewOutcome,
  ReviewStatus,
  SupportTicketCategory,
  UserRole,
} from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import { POST as adminClaimAction } from "@/app/api/admin/claims/[claimId]/route";
import { POST as adminSupportMessage } from "@/app/api/admin/support/[id]/messages/route";
import { POST as adminSupportStatus } from "@/app/api/admin/support/[id]/status/route";
import { POST as createSupportTicket } from "@/app/api/support/route";
import { POST as markSupportRead } from "@/app/api/support/[id]/read/route";
import { POST as supportMessage } from "@/app/api/support/[id]/messages/route";
import { POST as regenerateClaimCode } from "@/app/api/seller/claims/[claimId]/regenerate-code/route";
import { POST as sellerReply } from "@/app/api/seller/reviews/[reviewId]/reply/route";
import { registerUser, RegistrationError } from "@/lib/auth/registration";
import { createSession } from "@/lib/auth/session";
import { markAdminMessagesRead } from "@/lib/support";
import { markUserMessagesRead } from "@/features/support/workflow";
import { prisma } from "@/lib/db";

const enabled = process.env.RUN_PHASE6_DB_INTEGRATION === "1";
const runId = randomUUID().replaceAll("-", "").slice(0, 12);
const emailPrefix = `pagecheck-phase6-${runId}-`;
const userIds: number[] = [];
const pageIds: number[] = [];
const claimIds: number[] = [];
const reviewIds: number[] = [];
const ticketIds: number[] = [];

async function createUser(role: UserRole, suffix: string, bannedAt: Date | null = null) {
  const user = await prisma.user.create({
    data: {
      name: `Phase 6 ${suffix}`,
      email: `${emailPrefix}${suffix}@example.test`,
      password: "unused-test-password",
      role,
      bannedAt,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    select: { id: true },
  });
  userIds.push(user.id);
  return user;
}

async function sessionFor(userId: number, restricted = false) {
  return createSession(
    userId,
    restricted,
    new Request("https://pagecheck.test"),
    prisma,
  );
}

function request(
  path: string,
  token: string,
  fields: Record<string, string> = {},
) {
  const url = new URL(path, "https://pagecheck.test");
  return new Request(url, {
    method: "POST",
    headers: {
      accept: "application/json",
      origin: url.origin,
      "content-type": "application/x-www-form-urlencoded",
      cookie: `pagecheck_session=${token}`,
    },
    body: new URLSearchParams(fields),
  });
}

async function createReview(userId: number, pageId: number, body: string) {
  const review = await prisma.review.create({
    data: {
      userId,
      pageId,
      rating: 5,
      outcome: ReviewOutcome.as_expected,
      body,
      status: ReviewStatus.published,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    select: { id: true },
  });
  reviewIds.push(review.id);
  return review;
}

describe.skipIf(!enabled)("Phase 6 workflows on a disposable branch", () => {
  afterAll(async () => {
    await prisma.adminAction.deleteMany({
      where: {
        targetType: { in: ["page_claim", "support_ticket"] },
        targetId: { in: [...claimIds, ...ticketIds] },
      },
    });
    await prisma.supportTicket.deleteMany({ where: { id: { in: ticketIds } } });
    await prisma.reviewReply.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.review.deleteMany({ where: { id: { in: reviewIds } } });
    await prisma.pageClaim.deleteMany({ where: { id: { in: claimIds } } });
    await prisma.page.deleteMany({ where: { id: { in: pageIds } } });
    await prisma.authSession.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.emailVerificationToken.deleteMany({
      where: { userId: { in: userIds } },
    });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  }, 90_000);

  it("verifies claims, gates seller replies, and preserves support restrictions", async () => {
    const admin = await createUser(UserRole.admin, "admin");
    const buyer = await createUser(UserRole.buyer, "buyer");
    const otherBuyer = await createUser(UserRole.buyer, "other-buyer");
    const sellerEmail = `${emailPrefix}seller@example.test`;
    const sellerRegistration = await registerUser({
      name: "Phase 6 Seller",
      email: sellerEmail,
      password: "a secure phase six password",
      role: "seller",
      platform: "instagram",
      handle: `pc${runId}`,
    });
    userIds.push(sellerRegistration.user.id);
    const seller = await prisma.user.findUniqueOrThrow({
      where: { id: sellerRegistration.user.id },
    });
    const seller2 = await createUser(UserRole.seller, "second-seller");
    const bannedBuyer = await createUser(
      UserRole.buyer,
      "banned-buyer",
      new Date(),
    );
    const adminSession = await sessionFor(admin.id);
    const buyerSession = await sessionFor(buyer.id);
    const otherBuyerSession = await sessionFor(otherBuyer.id);
    const sellerSession = await sessionFor(seller.id);
    const seller2Session = await sessionFor(seller2.id);
    const restrictedSession = await sessionFor(bannedBuyer.id, true);

    const claim = await prisma.pageClaim.findFirstOrThrow({
      where: { userId: seller.id, status: "pending" },
    });
    claimIds.push(claim.id);
    expect(claim.verificationCode).toMatch(/^[a-f0-9]{24}$/);
    if (!claim.createdAt || !claim.verificationCodeExpiresAt) {
      throw new Error("Seller registration must timestamp its claim verification code");
    }
    expect(
      claim.verificationCodeExpiresAt.getTime() - claim.createdAt.getTime(),
    ).toBe(7 * 24 * 60 * 60 * 1000);

    const firstCode = claim.verificationCode;
    const regenerated = await regenerateClaimCode(
      request(`/api/seller/claims/${claim.id}/regenerate-code`, sellerSession.token),
      { params: Promise.resolve({ claimId: String(claim.id) }) },
    );
    expect(regenerated.status).toBe(200);
    const updatedClaim = await prisma.pageClaim.findUniqueOrThrow({
      where: { id: claim.id },
    });
    expect(updatedClaim.verificationCode).not.toBe(firstCode);
    expect(updatedClaim.verificationCodeUsedAt).toBeNull();

    await prisma.pageClaim.update({
      where: { id: claim.id },
      data: { verificationCodeExpiresAt: new Date(Date.now() - 1000) },
    });
    const expiredApproval = await adminClaimAction(
      request(`/api/admin/claims/${claim.id}`, adminSession.token, {
        action: "approve",
        code_confirmed: "1",
        source_confirmed: "1",
      }),
      { params: Promise.resolve({ claimId: String(claim.id) }) },
    );
    expect(expiredApproval.status).toBe(409);
    const secondRegeneration = await regenerateClaimCode(
      request(`/api/seller/claims/${claim.id}/regenerate-code`, sellerSession.token),
      { params: Promise.resolve({ claimId: String(claim.id) }) },
    );
    expect(secondRegeneration.status).toBe(200);

    const unconfirmed = await adminClaimAction(
      request(`/api/admin/claims/${claim.id}`, adminSession.token, {
        action: "approve",
      }),
      { params: Promise.resolve({ claimId: String(claim.id) }) },
    );
    expect(unconfirmed.status).toBe(422);
    expect((await prisma.pageClaim.findUniqueOrThrow({ where: { id: claim.id } })).status)
      .toBe("pending");

    const approved = await adminClaimAction(
      request(`/api/admin/claims/${claim.id}`, adminSession.token, {
        action: "approve",
        code_confirmed: "1",
        source_confirmed: "1",
      }),
      { params: Promise.resolve({ claimId: String(claim.id) }) },
    );
    expect(approved.status).toBe(200);
    const approvedClaim = await prisma.pageClaim.findUniqueOrThrow({
      where: { id: claim.id },
    });
    expect(approvedClaim.status).toBe("approved");
    expect(approvedClaim.verificationCode).toBeNull();
    expect(approvedClaim.verificationCodeUsedAt).not.toBeNull();
    const repeatedApproval = await adminClaimAction(
      request(`/api/admin/claims/${claim.id}`, adminSession.token, {
        action: "approve",
        code_confirmed: "1",
        source_confirmed: "1",
      }),
      { params: Promise.resolve({ claimId: String(claim.id) }) },
    );
    expect(repeatedApproval.status).toBe(409);
    const page = await prisma.page.findFirstOrThrow({
      where: { platform: claim.platform, handleKey: claim.handleKey },
    });
    pageIds.push(page.id);
    expect(page.claimedBy).toBe(seller.id);
    expect(
      await prisma.adminAction.count({
        where: {
          action: "claim_approved",
          targetType: "page_claim",
          targetId: claim.id,
          adminId: admin.id,
        },
      }),
    ).toBe(1);
    const rejectedHandle = `rej${runId}`;
    const rejectedClaim = await prisma.pageClaim.create({
      data: {
        userId: seller2.id,
        platform: Platform.telegram,
        handle: rejectedHandle,
        handleKey: rejectedHandle.toLowerCase(),
        status: "pending",
        verificationCode: "3".repeat(24),
        verificationCodeExpiresAt: new Date(Date.now() + 7 * 86_400_000),
        createdAt: new Date(),
      },
      select: { id: true },
    });
    claimIds.push(rejectedClaim.id);
    const rejected = await adminClaimAction(
      request(`/api/admin/claims/${rejectedClaim.id}`, adminSession.token, {
        action: "reject",
        reason: "Profile verification failed",
      }),
      { params: Promise.resolve({ claimId: String(rejectedClaim.id) }) },
    );
    expect(rejected.status).toBe(200);
    expect(
      (await prisma.pageClaim.findUniqueOrThrow({
        where: { id: rejectedClaim.id },
      })).status,
    ).toBe("rejected");

    const review = await createReview(buyer.id, page.id, "Published purchase review");
    const sellerReplyResponse = await sellerReply(
      request(`/api/seller/reviews/${review.id}/reply`, sellerSession.token, {
        body: "Seller response",
      }),
      { params: Promise.resolve({ reviewId: String(review.id) }) },
    );
    expect(sellerReplyResponse.status).toBe(201);
    const duplicateReply = await sellerReply(
      request(`/api/seller/reviews/${review.id}/reply`, sellerSession.token, {
        body: "Duplicate response",
      }),
      { params: Promise.resolve({ reviewId: String(review.id) }) },
    );
    expect(duplicateReply.status).toBe(409);
    const newReview = await createReview(otherBuyer.id, page.id, "Another published review");
    const revokeResponse = await adminClaimAction(
      request(`/api/admin/claims/${claim.id}`, adminSession.token, {
        action: "revoke",
        reason: "Ownership proof no longer valid",
      }),
      { params: Promise.resolve({ claimId: String(claim.id) }) },
    );
    expect(revokeResponse.status).toBe(200);
    expect(
      (await prisma.page.findUniqueOrThrow({ where: { id: page.id } })).claimedBy,
    ).toBeNull();
    const deniedAfterRevoke = await sellerReply(
      request(`/api/seller/reviews/${newReview.id}/reply`, sellerSession.token, {
        body: "Should not be accepted",
      }),
      { params: Promise.resolve({ reviewId: String(newReview.id) }) },
    );
    expect(deniedAfterRevoke.status).toBe(404);
    const deniedOtherSeller = await sellerReply(
      request(`/api/seller/reviews/${review.id}/reply`, seller2Session.token, {
        body: "Not page owner",
      }),
      { params: Promise.resolve({ reviewId: String(review.id) }) },
    );
    expect(deniedOtherSeller.status).toBe(404);

    const activeHandle = `Unique${runId}`;
    const activeClaim = await prisma.pageClaim.create({
      data: {
        userId: seller.id,
        platform: Platform.instagram,
        handle: activeHandle,
        handleKey: activeHandle.toLowerCase(),
        status: "pending",
        verificationCode: "1".repeat(24),
        verificationCodeExpiresAt: new Date(Date.now() + 7 * 86_400_000),
      },
      select: { id: true },
    });
    claimIds.push(activeClaim.id);
    await expect(
      registerUser({
        name: "Conflicting seller",
        email: `${emailPrefix}conflicting-seller@example.test`,
        password: "a secure phase six password",
        role: "seller",
        platform: "instagram",
        handle: activeHandle,
      }),
    ).rejects.toBeInstanceOf(RegistrationError);
    await expect(
      prisma.pageClaim.create({
        data: {
          userId: seller2.id,
          platform: Platform.instagram,
          handle: activeHandle,
          handleKey: activeHandle.toLowerCase(),
          status: "pending",
          verificationCode: "2".repeat(24),
          verificationCodeExpiresAt: new Date(Date.now() + 7 * 86_400_000),
        },
      }),
    ).rejects.toMatchObject({
      code: "P2002",
    });

    const ticketResponse = await createSupportTicket(
      request("/api/support", buyerSession.token, {
        subject: "Purchase support",
        category: SupportTicketCategory.report_problem,
        body: "Please review this purchase issue.",
        page_id: String(page.id),
        review_id: String(review.id),
      }),
    );
    expect(ticketResponse.status).toBe(201);
    const ticket = await prisma.supportTicket.findFirstOrThrow({
      where: { userId: buyer.id, subject: "Purchase support" },
    });
    ticketIds.push(ticket.id);
    expect(ticket.reviewId).toBe(review.id);
    expect(ticket.pageId).toBe(page.id);

    const invalidContext = await createSupportTicket(
      request("/api/support", otherBuyerSession.token, {
        subject: "Invalid context",
        category: SupportTicketCategory.general,
        body: "This ticket references another buyer review.",
        review_id: String(review.id),
      }),
    );
    expect(invalidContext.status).toBe(422);

    const ownerDenied = await supportMessage(
      request(`/api/support/${ticket.id}/messages`, otherBuyerSession.token, {
        body: "This is not my ticket.",
      }),
      { params: Promise.resolve({ id: String(ticket.id) }) },
    );
    expect(ownerDenied.status).toBe(404);

    const adminReply = await adminSupportMessage(
      request(`/api/admin/support/${ticket.id}/messages`, adminSession.token, {
        body: "We are reviewing your issue.",
      }),
      { params: Promise.resolve({ id: String(ticket.id) }) },
    );
    expect(adminReply.status).toBe(201);
    expect(
      (await prisma.supportTicket.findUniqueOrThrow({ where: { id: ticket.id } })).status,
    ).toBe("answered");
    const userReply = await supportMessage(
      request(`/api/support/${ticket.id}/messages`, buyerSession.token, {
        body: "Thank you for the update.",
      }),
      { params: Promise.resolve({ id: String(ticket.id) }) },
    );
    expect(userReply.status).toBe(201);
    expect(
      (await prisma.supportTicket.findUniqueOrThrow({ where: { id: ticket.id } })).status,
    ).toBe("open");

    const markRead = await markSupportRead(
      request(`/api/support/${ticket.id}/read`, buyerSession.token),
      { params: Promise.resolve({ id: String(ticket.id) }) },
    );
    expect(markRead.status).toBe(200);
    expect(
      await prisma.supportMessage.count({
        where: { ticketId: ticket.id, isAdmin: true, readAt: null },
      }),
    ).toBe(0);
    await markUserMessagesRead(ticket.id);
    expect(
      await prisma.supportMessage.count({
        where: { ticketId: ticket.id, isAdmin: false, readAt: null },
      }),
    ).toBe(0);

    const closeResponse = await adminSupportStatus(
      request(`/api/admin/support/${ticket.id}/status`, adminSession.token, {
        action: "close",
      }),
      { params: Promise.resolve({ id: String(ticket.id) }) },
    );
    expect(closeResponse.status).toBe(200);
    const reopenResponse = await adminSupportStatus(
      request(`/api/admin/support/${ticket.id}/status`, adminSession.token, {
        action: "reopen",
      }),
      { params: Promise.resolve({ id: String(ticket.id) }) },
    );
    expect(reopenResponse.status).toBe(200);

    const bannedReply = await supportMessage(
      request(`/api/support/${ticket.id}/messages`, restrictedSession.token, {
        body: "A restricted user cannot write.",
      }),
      { params: Promise.resolve({ id: String(ticket.id) }) },
    );
    expect(bannedReply.status).toBe(403);
    const bannedCreate = await createSupportTicket(
      request("/api/support", restrictedSession.token, {
        subject: "Restricted request",
        category: SupportTicketCategory.general,
        body: "A restricted user cannot create a ticket.",
      }),
    );
    expect(bannedCreate.status).toBe(403);

    const unreadAdminMessage = await prisma.supportMessage.create({
      data: {
        ticketId: ticket.id,
        senderId: admin.id,
        body: "Unread for restricted user.",
        isAdmin: true,
        createdAt: new Date(),
      },
      select: { id: true },
    });
    await markAdminMessagesRead(ticket.id, true);
    const bannedReadAttempt = await markSupportRead(
      request(`/api/support/${ticket.id}/read`, restrictedSession.token),
      { params: Promise.resolve({ id: String(ticket.id) }) },
    );
    expect(bannedReadAttempt.status).toBe(403);
    expect(
      (await prisma.supportMessage.findUniqueOrThrow({
        where: { id: unreadAdminMessage.id },
      })).readAt,
    ).toBeNull();

    for (let index = 0; index < 4; index += 1) {
      const response = await createSupportTicket(
        request("/api/support", buyerSession.token, {
          subject: `Rate test ${index}`,
          category: SupportTicketCategory.general,
          body: "A support message for rate-limit testing.",
        }),
      );
      expect(response.status).toBe(201);
      const created = await prisma.supportTicket.findFirstOrThrow({
        where: { userId: buyer.id, subject: `Rate test ${index}` },
        select: { id: true },
      });
      ticketIds.push(created.id);
    }
    const ticketLimitResponse = await createSupportTicket(
      request("/api/support", buyerSession.token, {
        subject: "Over ticket limit",
        category: SupportTicketCategory.general,
        body: "This request should be rate limited.",
      }),
    );
    expect(ticketLimitResponse.status).toBe(429);

    await prisma.supportMessage.createMany({
      data: Array.from({ length: 15 }, (_, index) => ({
        ticketId: ticket.id,
        senderId: buyer.id,
        body: `Rate-limit fixture ${index}`,
        isAdmin: false,
        createdAt: new Date(),
      })),
    });
    const messageLimitResponse = await supportMessage(
      request(`/api/support/${ticket.id}/messages`, buyerSession.token, {
        body: "This message should be rate limited.",
      }),
      { params: Promise.resolve({ id: String(ticket.id) }) },
    );
    expect(messageLimitResponse.status).toBe(429);
  }, 240_000);
});
