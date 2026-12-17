import { randomUUID } from "node:crypto";
import {
  Platform,
  ReviewOutcome,
  ReviewStatus,
  UserRole,
} from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import {
  findPublicPageByHandle,
  getPublicPageStats,
  getPublicReviews,
} from "@/lib/pages/profile-queries";

const enabled = process.env.RUN_PAGE_PROFILE_DB_INTEGRATION === "1";
const suffix = randomUUID().replaceAll("-", "").slice(0, 20);
const emailPrefix = `pagecheck-profile-${suffix}-`;
const createdPageIds: number[] = [];

describe.skipIf(!enabled)("public page profile database queries", () => {
  afterAll(async () => {
    await prisma.page.deleteMany({
      where: { id: { in: createdPageIds } },
    });
    await prisma.user.deleteMany({
      where: { email: { startsWith: emailPrefix } },
    });
    await prisma.$disconnect();
  });

  it("filters, aggregates, sorts, and paginates only public review data", async () => {
    const users = await prisma.user.createMany({
      data: Array.from({ length: 15 }, (_, index) => ({
        name: `Profile Test User ${index}`,
        email: `${emailPrefix}${String(index).padStart(2, "0")}@example.test`,
        password: "unused",
        role: index === 14 ? UserRole.seller : UserRole.buyer,
        createdAt: new Date("2020-01-01T00:00:00.000Z"),
      })),
    });
    expect(users.count).toBe(15);

    const testUsers = await prisma.user.findMany({
      where: { email: { startsWith: emailPrefix } },
      orderBy: { email: "asc" },
      select: { id: true, email: true },
    });
    const pageHandle = `Profile${suffix}`;
    const page = await prisma.page.create({
      data: {
        platform: Platform.instagram,
        handle: pageHandle,
        handleKey: pageHandle.toLowerCase(),
      },
    });
    createdPageIds.push(page.id);

    const zeroScoreHandle = `Zero${suffix}`;
    const zeroScorePage = await prisma.page.create({
      data: {
        platform: Platform.telegram,
        handle: zeroScoreHandle,
        handleKey: zeroScoreHandle.toLowerCase(),
      },
    });
    createdPageIds.push(zeroScorePage.id);

    const baseTime = Date.UTC(2999, 0, 1, 0, 0);
    const reviewInputs = Array.from({ length: 12 }, (_, index) => ({
      userId: testUsers[index].id,
      pageId: page.id,
      rating: 5,
      outcome: ReviewOutcome.as_expected,
      body: `Public review ${index}`,
      status: ReviewStatus.published,
      scoreWeight: 1,
      createdAt: new Date(baseTime + index * 60_000),
      ...(index === 10
        ? { editedAt: new Date(baseTime + 20 * 60_000) }
        : {}),
      ...(index === 11
        ? {
            proofPath: "private/proof-path.jpg",
            proofVerifiedAt: new Date(baseTime),
          }
        : {}),
    }));

    await prisma.review.createMany({ data: reviewInputs });
    await prisma.review.create({
      data: {
        userId: testUsers[12].id,
        pageId: page.id,
        rating: 1,
        outcome: ReviewOutcome.scam,
        body: "Published but held from score",
        status: ReviewStatus.published,
        scoreWeight: 100,
        heldFromScore: true,
        createdAt: new Date(baseTime + 12 * 60_000),
      },
    });
    await prisma.review.create({
      data: {
        userId: testUsers[13].id,
        pageId: page.id,
        rating: 1,
        outcome: ReviewOutcome.scam,
        body: "Hidden content must not appear",
        status: ReviewStatus.hidden,
        scoreWeight: 100,
        proofPath: "private/hidden-proof.jpg",
        createdAt: new Date(baseTime + 13 * 60_000),
      },
    });
    await prisma.review.create({
      data: {
        userId: testUsers[0].id,
        pageId: zeroScorePage.id,
        rating: 1,
        outcome: ReviewOutcome.scam,
        body: "No eligible score weight",
        status: ReviewStatus.published,
        scoreWeight: 0,
      },
    });

    const reviews = await prisma.review.findMany({
      where: { pageId: page.id, status: ReviewStatus.published },
      orderBy: { createdAt: "asc" },
      select: { id: true, userId: true, body: true },
    });
    const targetReview = reviews.find((review) => review.body === "Public review 11");
    const secondReview = reviews.find((review) => review.body === "Public review 10");
    if (!targetReview || !secondReview) {
      throw new Error("Profile fixture reviews were not created.");
    }

    const publishedReply = await prisma.reviewReply.create({
      data: {
        reviewId: targetReview.id,
        userId: testUsers[14].id,
        body: "Published seller reply",
        status: "published",
      },
    });
    await prisma.reviewReply.create({
      data: {
        reviewId: secondReview.id,
        userId: testUsers[14].id,
        body: "Unpublished seller reply",
        status: "hidden",
      },
    });
    await prisma.reviewVote.createMany({
      data: [
        { reviewId: targetReview.id, userId: testUsers[13].id, value: 1 },
        { reviewId: targetReview.id, userId: testUsers[12].id, value: 1 },
        { reviewId: secondReview.id, userId: testUsers[13].id, value: -1 },
        { reviewId: secondReview.id, userId: testUsers[12].id, value: 1 },
      ],
    });
    await prisma.reviewReplyVote.createMany({
      data: [
        {
          reviewReplyId: publishedReply.id,
          userId: testUsers[13].id,
          value: 1,
        },
        {
          reviewReplyId: publishedReply.id,
          userId: testUsers[12].id,
          value: -1,
        },
      ],
    });

    expect(
      await findPublicPageByHandle("instagram", pageHandle.toUpperCase()),
    ).toMatchObject({ id: page.id, handle: pageHandle });
    expect(await findPublicPageByHandle("basalam", pageHandle)).toBeNull();

    const stats = await getPublicPageStats(page.id);
    expect(stats).toEqual({
      reviewCount: 13,
      heldReviewCount: 1,
      averageRating: 5,
      asExpectedPercent: 100,
      problemPercent: 0,
    });
    expect(await getPublicPageStats(zeroScorePage.id)).toEqual({
      reviewCount: 1,
      heldReviewCount: 0,
      averageRating: null,
      asExpectedPercent: 0,
      problemPercent: 0,
    });

    const newestFirstPage = await getPublicReviews(page.id, "newest", 1, testUsers[13].id);
    const newestSecondPage = await getPublicReviews(page.id, "newest", 2, testUsers[13].id);
    expect(newestFirstPage).toHaveLength(10);
    expect(newestSecondPage).toHaveLength(3);
    expect(newestFirstPage[0].body).toBe("Published but held from score");
    expect(
      [...newestFirstPage, ...newestSecondPage].some((review) =>
        review.body.includes("Hidden content"),
      ),
    ).toBe(false);

    const helpfulPage = await getPublicReviews(page.id, "helpful", 1, testUsers[13].id);
    expect(helpfulPage[0].id).toBe(targetReview.id);
    expect(helpfulPage[0]).toMatchObject({
      currentVote: 1,
      likesCount: 2,
      dislikesCount: 0,
      proofVerified: true,
      reply: {
        body: "Published seller reply",
        authorName: "Profile Test User 14",
        currentVote: 1,
        likesCount: 1,
        dislikesCount: 1,
      },
    });
    expect(Object.keys(helpfulPage[0])).not.toContain("proofPath");
    expect(helpfulPage[0].reply?.body).not.toContain("Unpublished");
    expect(helpfulPage.find((review) => review.id === secondReview.id)).toMatchObject({
      currentVote: -1,
      likesCount: 1,
      dislikesCount: 1,
      reply: null,
    });
  }, 60_000);
});
