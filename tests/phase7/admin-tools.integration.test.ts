import { randomUUID } from "node:crypto";
import {
  Platform,
  ReviewOutcome,
  ReviewStatus,
  UserRole,
} from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const blob = vi.hoisted(() => ({
  del: vi.fn(),
  get: vi.fn(),
  put: vi.fn(),
}));

vi.mock("@vercel/blob", () => ({
  del: blob.del,
  get: blob.get,
  put: blob.put,
}));

import { POST as editPageHandle } from "@/app/api/admin/pages/[pageId]/handle/route";
import { POST as moderateReply } from "@/app/api/admin/replies/[replyId]/moderate/route";
import { POST as moderateReview } from "@/app/api/admin/reviews/[reviewId]/moderate/route";
import { POST as verifyProof } from "@/app/api/admin/reviews/[reviewId]/verify-proof/route";
import { GET as getProof } from "@/app/api/proofs/[proofId]/route";
import { POST as createReview } from "@/app/api/pages/[pageId]/reviews/route";
import { createSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

const enabled = process.env.RUN_PHASE7_DB_INTEGRATION === "1";
const runId = randomUUID().replaceAll("-", "").slice(0, 12);
const emailPrefix = `pagecheck-phase7-${runId}-`;
const userIds: number[] = [];
const pageIds: number[] = [];
const claimIds: number[] = [];
const reviewIds: number[] = [];

const png = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44,
  0xae, 0x42, 0x60, 0x82,
]);

async function createUser(role: UserRole, suffix: string) {
  const user = await prisma.user.create({
    data: {
      name: `Phase 7 ${suffix}`,
      email: `${emailPrefix}${suffix}@example.test`,
      password: "unused-test-password",
      role,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date(),
    },
    select: { id: true },
  });
  userIds.push(user.id);
  return user;
}

async function sessionFor(userId: number) {
  const session = await createSession(
    userId,
    false,
    new Request("https://pagecheck.test"),
    prisma,
  );
  return session.token;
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

describe.skipIf(!enabled)("Phase 7 admin and private proof flows", () => {
  beforeAll(() => {
    blob.put.mockResolvedValue({ pathname: "review-proofs/phase7-test.png" });
    blob.get.mockImplementation(async () => ({
      statusCode: 200,
      stream: new ReadableStream(),
    }));
    blob.del.mockResolvedValue(undefined);
  });

  afterAll(async () => {
    await prisma.adminAction.deleteMany({
      where: { adminId: { in: userIds } },
    });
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

  it("keeps proof private and audits handle edits and moderation", async () => {
    const admin = await createUser(UserRole.admin, "admin");
    const buyer = await createUser(UserRole.buyer, "buyer");
    const otherBuyer = await createUser(UserRole.buyer, "other-buyer");
    const seller = await createUser(UserRole.seller, "seller");
    const adminSession = await sessionFor(admin.id);
    const buyerSession = await sessionFor(buyer.id);
    const otherBuyerSession = await sessionFor(otherBuyer.id);

    const page = await prisma.page.create({
      data: {
        platform: Platform.instagram,
        handle: `pc${runId}`,
        handleKey: `pc${runId}`,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      select: { id: true },
    });
    pageIds.push(page.id);
    const claim = await prisma.pageClaim.create({
      data: {
        userId: seller.id,
        platform: Platform.instagram,
        handle: `pc${runId}`,
        handleKey: `pc${runId}`,
        status: "pending",
        verificationCode: "phase7-test-verification",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      select: { id: true },
    });
    claimIds.push(claim.id);

    const changedHandle = `new${runId}`;
    const handleResponse = await editPageHandle(
      request(`/api/admin/pages/${page.id}/handle`, adminSession, {
        handle: changedHandle,
      }),
      { params: Promise.resolve({ pageId: String(page.id) }) },
    );
    expect(handleResponse.status).toBe(200);
    expect(
      await prisma.page.findUniqueOrThrow({ where: { id: page.id } }),
    ).toMatchObject({ handle: changedHandle, handleKey: changedHandle });
    expect(
      await prisma.pageClaim.findUniqueOrThrow({ where: { id: claim.id } }),
    ).toMatchObject({ handle: changedHandle, handleKey: changedHandle });
    expect(
      await prisma.adminAction.findFirst({
        where: {
          action: "page_handle_updated",
          targetType: "page",
          targetId: page.id,
          adminId: admin.id,
        },
      }),
    ).not.toBeNull();

    const formData = new FormData();
    formData.set("rating", "5");
    formData.set("outcome", ReviewOutcome.as_expected);
    formData.set(
      "body",
      "The order arrived on time and matched the shop description. Communication was clear.",
    );
    formData.set("proof", new File([png], "receipt.png", { type: "text/plain" }));
    const createUrl = new URL(`/api/pages/${page.id}/reviews`, "https://pagecheck.test");
    const reviewResponse = await createReview(
      new Request(createUrl, {
        method: "POST",
        headers: {
          accept: "application/json",
          origin: createUrl.origin,
          cookie: `pagecheck_session=${buyerSession}`,
        },
        body: formData,
      }),
      { params: Promise.resolve({ pageId: String(page.id) }) },
    );
    expect(reviewResponse.status).toBe(201);
    const reviewResult = (await reviewResponse.json()) as { redirectTo: string };
    expect(reviewResult.redirectTo).toContain("review-published");
    const review = await prisma.review.findFirstOrThrow({
      where: { pageId: page.id, userId: buyer.id },
    });
    reviewIds.push(review.id);
    expect(review.riskScore).toBe(0);
    expect(review.proofVerifiedAt).toBeNull();
    expect(review.proofPath).not.toContain("://");
    const proofAsset = await prisma.proofAsset.findFirstOrThrow({
      where: { reviewId: review.id },
    });
    expect(proofAsset.verificationState).toBe("pending");

    const deniedProof = await getProof(
      new Request(`https://pagecheck.test/api/proofs/${proofAsset.id}`, {
        headers: { cookie: `pagecheck_session=${otherBuyerSession}` },
      }),
      { params: Promise.resolve({ proofId: String(proofAsset.id) }) },
    );
    expect(deniedProof.status).toBe(404);
    expect(blob.get).not.toHaveBeenCalled();

    const allowedProof = await getProof(
      new Request(`https://pagecheck.test/api/proofs/${proofAsset.id}`, {
        headers: { cookie: `pagecheck_session=${buyerSession}` },
      }),
      { params: Promise.resolve({ proofId: String(proofAsset.id) }) },
    );
    expect(allowedProof.status).toBe(200);
    expect(blob.get).toHaveBeenCalledWith(
      proofAsset.storageKey,
      { access: "private" },
    );
    const adminProof = await getProof(
      new Request(`https://pagecheck.test/api/proofs/${proofAsset.id}`, {
        headers: { cookie: `pagecheck_session=${adminSession}` },
      }),
      { params: Promise.resolve({ proofId: String(proofAsset.id) }) },
    );
    expect(adminProof.status).toBe(200);

    const verifyResponse = await verifyProof(
      request(`/api/admin/reviews/${review.id}/verify-proof`, adminSession, {
        reason: "Receipt matches the review.",
      }),
      { params: Promise.resolve({ reviewId: String(review.id) }) },
    );
    expect(verifyResponse.status).toBe(200);
    expect(
      await prisma.review.findUniqueOrThrow({ where: { id: review.id } }),
    ).toMatchObject({
      status: ReviewStatus.published,
      proofVerifiedAt: expect.any(Date),
    });
    expect(
      await prisma.adminAction.findFirst({
        where: {
          action: "review_proof_verified",
          targetId: review.id,
          adminId: admin.id,
        },
      }),
    ).not.toBeNull();

    const hideResponse = await moderateReview(
      request(`/api/admin/reviews/${review.id}/moderate`, adminSession, {
        action: "hide",
        reason: "Admin moderation test",
        return_to: "/admin/reviews",
      }),
      { params: Promise.resolve({ reviewId: String(review.id) }) },
    );
    expect(hideResponse.status).toBe(200);
    expect(
      await prisma.review.findUniqueOrThrow({ where: { id: review.id } }),
    ).toMatchObject({ status: ReviewStatus.hidden });

    const restoreResponse = await moderateReview(
      request(`/api/admin/reviews/${review.id}/moderate`, adminSession, {
        action: "restore",
        reason: "Admin restore test",
        return_to: "/admin/reviews",
      }),
      { params: Promise.resolve({ reviewId: String(review.id) }) },
    );
    expect(restoreResponse.status).toBe(200);
    expect(
      await prisma.review.findUniqueOrThrow({ where: { id: review.id } }),
    ).toMatchObject({ status: ReviewStatus.published });

    const reply = await prisma.reviewReply.create({
      data: {
        reviewId: review.id,
        userId: seller.id,
        body: "Seller response",
        status: "published",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      select: { id: true },
    });
    const replyResponse = await moderateReply(
      request(`/api/admin/replies/${reply.id}/moderate`, adminSession, {
        action: "hide",
        reason: "Admin reply moderation test",
      }),
      { params: Promise.resolve({ replyId: String(reply.id) }) },
    );
    expect(replyResponse.status).toBe(200);
    expect(
      await prisma.reviewReply.findUniqueOrThrow({ where: { id: reply.id } }),
    ).toMatchObject({ status: "hidden" });
    const restoreReplyResponse = await moderateReply(
      request(`/api/admin/replies/${reply.id}/moderate`, adminSession, {
        action: "restore",
        reason: "Admin reply restore test",
      }),
      { params: Promise.resolve({ replyId: String(reply.id) }) },
    );
    expect(restoreReplyResponse.status).toBe(200);
    expect(
      await prisma.reviewReply.findUniqueOrThrow({ where: { id: reply.id } }),
    ).toMatchObject({ status: "published", hiddenReason: null });
    expect(
      await prisma.adminAction.count({
        where: {
          adminId: admin.id,
          targetId: { in: [page.id, review.id, reply.id] },
          action: {
            in: [
              "page_handle_updated",
              "review_proof_verified",
              "review_hidden",
              "review_restored",
              "reply_hidden",
              "reply_restored",
            ],
          },
        },
      }),
    ).toBe(6);
  }, 120_000);
});
