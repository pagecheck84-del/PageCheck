import { randomUUID } from "node:crypto";
import {
  Platform,
  Prisma,
  ReviewOutcome,
  ReviewRevisionStatus,
  ReviewStatus,
  UserRole,
} from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import { PATCH as proposeRevision } from "@/app/api/reviews/[reviewId]/route";
import { POST as submitReview } from "@/app/api/pages/[pageId]/reviews/route";
import { createSession } from "@/lib/auth/session";
import { clearRateLimit } from "@/lib/auth/rate-limit";
import { prisma } from "@/lib/db";

const enabled = process.env.RUN_REVIEW_DB_INTEGRATION === "1";
const suffix = randomUUID().replaceAll("-", "").slice(0, 16);
const emailPrefix = `pagecheck-review-${suffix}-`;
const userIds: number[] = [];
const pageIds: number[] = [];
const limitUserIds: number[] = [];
let pageCounter = 0;

async function createUser(
  role: UserRole = UserRole.buyer,
  createdAt = new Date(Date.now() - 5 * 86_400_000),
  bannedAt: Date | null = null,
) {
  const user = await prisma.user.create({
    data: {
      name: `Review Test ${userIds.length}`,
      email: `${emailPrefix}${String(userIds.length).padStart(2, "0")}@example.test`,
      password: "unused",
      role,
      bannedAt,
      createdAt,
      updatedAt: createdAt,
    },
    select: { id: true },
  });
  userIds.push(user.id);
  return user;
}

async function createTestPage() {
  const handle = `Review${suffix}${String(pageCounter++).padStart(2, "0")}`;
  const page = await prisma.page.create({
    data: {
      platform: Platform.instagram,
      handle,
      handleKey: handle.toLowerCase(),
    },
    select: { id: true },
  });
  pageIds.push(page.id);
  return page;
}

async function sessionFor(userId: number, restricted = false) {
  return createSession(
    userId,
    restricted,
    new Request("https://pagecheck.test"),
    prisma,
  );
}

function reviewForm(overrides: Record<string, string> = {}) {
  const fields = {
    rating: "5",
    outcome: ReviewOutcome.as_expected,
    body: "تجربه‌ی خرید خوب و ارسال به‌موقع بود.",
    amount: "875000",
    purchased_at: "2026-10-01",
    ...overrides,
  };
  const formData = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    formData.set(key, value);
  }
  return formData;
}

function createRequest(
  pageId: number,
  token: string,
  formData: FormData,
  origin = "https://pagecheck.test",
) {
  return new Request(
    `https://pagecheck.test/api/pages/${pageId}/reviews`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        cookie: `pagecheck_session=${token}`,
        ...(origin ? { origin } : {}),
      },
      body: formData,
    },
  );
}

function editRequest(
  reviewId: number,
  token: string,
  formData: FormData,
) {
  return new Request(
    `https://pagecheck.test/api/reviews/${reviewId}`,
    {
      method: "PATCH",
      headers: {
        Accept: "application/json",
        cookie: `pagecheck_session=${token}`,
        origin: "https://pagecheck.test",
      },
      body: formData,
    },
  );
}

async function createSeedReview(
  userId: number,
  pageId: number,
  status: ReviewStatus = ReviewStatus.published,
) {
  return prisma.review.create({
    data: {
      userId,
      pageId,
      rating: 5,
      outcome: ReviewOutcome.as_expected,
      body: "نسخه‌ی تأییدشده‌ی فعلی",
      status,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    select: { id: true },
  });
}

describe.skipIf(!enabled)("buyer review workflow on a disposable branch", () => {
  afterAll(async () => {
    await Promise.all(
      limitUserIds.map((userId) =>
        clearRateLimit("review-submissions", String(userId), prisma),
      ),
    );
    await prisma.page.deleteMany({ where: { id: { in: pageIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  }, 90_000);

  it("enforces buyer role, active sessions, and same-origin requests", async () => {
    const page = await createTestPage();
    const seller = await createUser(UserRole.seller);
    const admin = await createUser(UserRole.admin);
    const bannedBuyer = await createUser(
      UserRole.buyer,
      new Date(),
      new Date(),
    );
    const sellerSession = await sessionFor(seller.id);
    const adminSession = await sessionFor(admin.id);
    const bannedSession = await sessionFor(bannedBuyer.id, true);

    const sellerResponse = await submitReview(
      createRequest(page.id, sellerSession.token, reviewForm()),
      { params: Promise.resolve({ pageId: String(page.id) }) },
    );
    const adminResponse = await submitReview(
      createRequest(page.id, adminSession.token, reviewForm()),
      { params: Promise.resolve({ pageId: String(page.id) }) },
    );
    const bannedResponse = await submitReview(
      createRequest(page.id, bannedSession.token, reviewForm()),
      { params: Promise.resolve({ pageId: String(page.id) }) },
    );
    const csrfResponse = await submitReview(
      createRequest(page.id, sellerSession.token, reviewForm(), ""),
      { params: Promise.resolve({ pageId: String(page.id) }) },
    );

    expect(sellerResponse.status).toBe(403);
    expect(adminResponse.status).toBe(403);
    expect(bannedResponse.status).toBe(403);
    expect(csrfResponse.status).toBe(403);
    expect(await prisma.review.count({ where: { pageId: page.id } })).toBe(0);
  }, 90_000);

  it("scores low-risk reviews, records events, and prevents duplicate pairs atomically", async () => {
    const buyer = await createUser();
    limitUserIds.push(buyer.id);
    const page = await createTestPage();
    const session = await sessionFor(buyer.id);

    const responses = await Promise.all([
      submitReview(
        createRequest(page.id, session.token, reviewForm()),
        { params: Promise.resolve({ pageId: String(page.id) }) },
      ),
      submitReview(
        createRequest(page.id, session.token, reviewForm()),
        { params: Promise.resolve({ pageId: String(page.id) }) },
      ),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([
      201,
      409,
    ]);
    const review = await prisma.review.findUniqueOrThrow({
      where: {
        reviews_user_id_page_id_unique: {
          userId: buyer.id,
          pageId: page.id,
        },
      },
    });
    expect(review.status).toBe(ReviewStatus.published);
    expect(review.heldFromScore).toBe(false);
    expect(review.riskScoringVersion).toBe(1);
    expect(review.riskAssessedAt).not.toBeNull();
    expect(review.scoreWeight.toNumber()).toBe(1);
    expect(review.reviewerIsNewAccount).toBe(false);
    expect(review.amount).toBe(875_000n);
    expect(review.purchasedAt?.toISOString().slice(0, 10)).toBe("2026-10-01");
    expect(
      await prisma.reviewSubmissionEvent.count({
        where: { reviewId: review.id, eventType: "review_submitted" },
      }),
    ).toBe(1);
  }, 90_000);

  it("applies the new-account daily cap and reduced score weight", async () => {
    const buyer = await createUser(
      UserRole.buyer,
      new Date(Date.now() - 2 * 86_400_000),
    );
    limitUserIds.push(buyer.id);
    const session = await sessionFor(buyer.id);
    const pages = await Promise.all([
      createTestPage(),
      createTestPage(),
      createTestPage(),
    ]);

    const first = await submitReview(
      createRequest(pages[0].id, session.token, reviewForm()),
      { params: Promise.resolve({ pageId: String(pages[0].id) }) },
    );
    const second = await submitReview(
      createRequest(pages[1].id, session.token, reviewForm()),
      { params: Promise.resolve({ pageId: String(pages[1].id) }) },
    );
    const third = await submitReview(
      createRequest(pages[2].id, session.token, reviewForm()),
      { params: Promise.resolve({ pageId: String(pages[2].id) }) },
    );

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(third.status).toBe(429);
    const reviews = await prisma.review.findMany({
      where: { userId: buyer.id },
    });
    expect(reviews).toHaveLength(2);
    expect(reviews.every((review) => review.reviewerIsNewAccount)).toBe(true);
    expect(reviews.every((review) => review.scoreWeight.toNumber() === 0.25)).toBe(true);
    expect(reviews.every((review) => review.status === ReviewStatus.published)).toBe(true);
  }, 90_000);

  it("limits submissions to five per hour", async () => {
    const buyer = await createUser();
    limitUserIds.push(buyer.id);
    const session = await sessionFor(buyer.id);
    const pages = await Promise.all(
      Array.from({ length: 6 }, () => createTestPage()),
    );

    const responses = [];
    for (const page of pages) {
      responses.push(
        await submitReview(
          createRequest(page.id, session.token, reviewForm()),
          { params: Promise.resolve({ pageId: String(page.id) }) },
        ),
      );
    }

    expect(responses.slice(0, 5).every((response) => response.status === 201)).toBe(true);
    expect(responses[5].status).toBe(429);
    expect(await prisma.review.count({ where: { userId: buyer.id } })).toBe(5);
  }, 90_000);

  it("proposes edits without mutating reviews and rejects hidden, unowned, or pending edits", async () => {
    const buyer = await createUser();
    const otherBuyer = await createUser();
    const session = await sessionFor(buyer.id);
    const page = await createTestPage();
    const review = await createSeedReview(buyer.id, page.id);
    await prisma.review.update({
      where: { id: review.id },
      data: { proofPath: "private/proof.jpg" },
    });

    const proposedForm = reviewForm({
      rating: "2",
      outcome: ReviewOutcome.late,
      body: "نسخه‌ی پیشنهادی برای ویرایش",
      amount: "0",
      purchased_at: "",
      remove_proof: "1",
    });
    const firstResponse = await proposeRevision(
      editRequest(review.id, session.token, proposedForm),
      { params: Promise.resolve({ reviewId: String(review.id) }) },
    );
    expect(firstResponse.status).toBe(201);

    const currentReview = await prisma.review.findUniqueOrThrow({
      where: { id: review.id },
    });
    expect(currentReview.body).toBe("نسخه‌ی تأییدشده‌ی فعلی");
    expect(currentReview.rating).toBe(5);
    expect(currentReview.proofPath).toBe("private/proof.jpg");

    const revision = await prisma.reviewRevision.findUniqueOrThrow({
      where: { pendingReviewId: review.id },
    });
    expect(revision.status).toBe(ReviewRevisionStatus.pending);
    expect(revision.beforeSnapshot).toMatchObject({
      body: "نسخه‌ی تأییدشده‌ی فعلی",
      proof_path: "private/proof.jpg",
    });
    expect(revision.proposedSnapshot).toMatchObject({
      rating: 2,
      body: "نسخه‌ی پیشنهادی برای ویرایش",
      amount: 0,
      proof_path: null,
    });
    expect(
      await prisma.reviewSubmissionEvent.count({
        where: { reviewId: review.id, eventType: "review_revision_proposed" },
      }),
    ).toBe(1);

    const duplicateResponse = await proposeRevision(
      editRequest(review.id, session.token, reviewForm()),
      { params: Promise.resolve({ reviewId: String(review.id) }) },
    );
    expect(duplicateResponse.status).toBe(409);

    const hiddenPage = await createTestPage();
    const hiddenReview = await createSeedReview(
      buyer.id,
      hiddenPage.id,
      ReviewStatus.hidden,
    );
    const hiddenResponse = await proposeRevision(
      editRequest(hiddenReview.id, session.token, reviewForm()),
      { params: Promise.resolve({ reviewId: String(hiddenReview.id) }) },
    );
    expect(hiddenResponse.status).toBe(403);

    const otherPage = await createTestPage();
    const otherReview = await createSeedReview(otherBuyer.id, otherPage.id);
    const unownedResponse = await proposeRevision(
      editRequest(otherReview.id, session.token, reviewForm()),
      { params: Promise.resolve({ reviewId: String(otherReview.id) }) },
    );
    expect(unownedResponse.status).toBe(403);
  }, 90_000);

  it("enforces review and daily revision limits", async () => {
    const buyer = await createUser();
    const session = await sessionFor(buyer.id);
    const samePage = await createTestPage();
    const sameReview = await createSeedReview(buyer.id, samePage.id);
    const oldRevisions = Array.from({ length: 3 }, (_, index) => ({
      reviewId: sameReview.id,
      userId: buyer.id,
      beforeSnapshot: { body: `old ${index}` },
      proposedSnapshot: { body: `proposal ${index}` },
      status: ReviewRevisionStatus.rejected,
      createdAt: new Date(Date.now() - 86_400_000),
    }));
    await prisma.reviewRevision.createMany({ data: oldRevisions });

    const reviewLimitResponse = await proposeRevision(
      editRequest(sameReview.id, session.token, reviewForm()),
      { params: Promise.resolve({ reviewId: String(sameReview.id) }) },
    );
    expect(reviewLimitResponse.status).toBe(429);
    expect((await reviewLimitResponse.json()).error).toBe(
      "review_edit_review_limit",
    );

    const dailyReviewIds = [];
    for (let index = 0; index < 5; index += 1) {
      const page = await createTestPage();
      const review = await createSeedReview(buyer.id, page.id);
      dailyReviewIds.push(review.id);
    }
    await prisma.reviewRevision.createMany({
      data: dailyReviewIds.map((reviewId) => ({
        reviewId,
        userId: buyer.id,
        beforeSnapshot: {} satisfies Prisma.InputJsonObject,
        proposedSnapshot: {} satisfies Prisma.InputJsonObject,
        status: ReviewRevisionStatus.rejected,
        createdAt: new Date(),
      })),
    });
    const targetPage = await createTestPage();
    const targetReview = await createSeedReview(buyer.id, targetPage.id);
    const dailyLimitResponse = await proposeRevision(
      editRequest(targetReview.id, session.token, reviewForm()),
      { params: Promise.resolve({ reviewId: String(targetReview.id) }) },
    );
    expect(dailyLimitResponse.status).toBe(429);
    expect((await dailyLimitResponse.json()).error).toBe(
      "review_edit_daily_limit",
    );
  }, 30_000);
});
