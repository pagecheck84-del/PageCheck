import { randomUUID } from "node:crypto";
import {
  Platform,
  ReviewOutcome,
  ReviewStatus,
} from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import {
  findPublicPagesByHandle,
  getRecentPublicPages,
} from "@/lib/pages/queries";

const enabled = process.env.RUN_PAGE_DB_INTEGRATION === "1";
const suffix = randomUUID().replaceAll("-", "").slice(0, 20);
const createdPageIds: number[] = [];
const createdUserIds: number[] = [];
const pagecheckTestUserEmail = `pagecheck-phase3-${suffix}@example.test`;

describe.skipIf(!enabled)("public home database queries", () => {
  afterAll(async () => {
    await prisma.review.deleteMany({
      where: { pageId: { in: createdPageIds } },
    });
    await prisma.page.deleteMany({
      where: { id: { in: createdPageIds } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: createdUserIds } },
    });
    await prisma.$disconnect();
  });

  it("limits and orders recent pages, applies weighted scores, and excludes unsupported platforms", async () => {
    const user = await prisma.user.create({
      data: {
        name: "Page discovery test",
        email: pagecheckTestUserEmail,
        password: "unused",
      },
    });
    createdUserIds.push(user.id);

    const pages = [];
    for (let index = 0; index < 13; index += 1) {
      const handle = `pc3${suffix}${index}`;
      const page = await prisma.page.create({
        data: {
          platform: Platform.instagram,
          handle,
          handleKey: handle.toLowerCase(),
        },
      });
      pages.push(page);
      createdPageIds.push(page.id);

      await prisma.review.create({
        data: {
          userId: user.id,
          pageId: page.id,
          rating: index === 12 ? 5 : 4,
          outcome: ReviewOutcome.as_expected,
          body: "Disposable discovery test review",
          status: ReviewStatus.published,
          scoreWeight: 1,
          createdAt: new Date(Date.UTC(2999, 0, 1, 0, index)),
        },
      });
    }

    const secondUser = await prisma.user.create({
      data: {
        name: "Page discovery second test",
        email: `pagecheck-phase3-second-${suffix}@example.test`,
        password: "unused",
      },
    });
    createdUserIds.push(secondUser.id);

    await prisma.review.create({
      data: {
        userId: secondUser.id,
        pageId: pages[12].id,
        rating: 1,
        outcome: ReviewOutcome.scam,
        body: "Weighted score test review",
        status: ReviewStatus.published,
        scoreWeight: 3,
        createdAt: new Date(Date.UTC(2999, 0, 1, 0, 14)),
      },
    });

    const recent = await getRecentPublicPages();
    expect(recent).toHaveLength(12);
    expect(recent.map((page) => page.id)).toEqual(
      pages.slice(1).reverse().map((page) => page.id),
    );
    expect(recent[0]).toMatchObject({
      id: pages[12].id,
      reviewCount: 2,
      averageRating: 2,
    });

    const sharedHandle = `same${suffix}`;
    const matchingPages = await Promise.all(
      [Platform.instagram, Platform.telegram, Platform.basalam].map(
        async (platform) => {
          const page = await prisma.page.create({
            data: {
              platform,
              handle: sharedHandle,
              handleKey: sharedHandle.toLowerCase(),
            },
          });
          createdPageIds.push(page.id);
          return page;
        },
      ),
    );

    const searchResults = await findPublicPagesByHandle({
      platform: null,
      handle: sharedHandle,
      handleKey: sharedHandle.toLowerCase(),
    });
    expect(searchResults.map((page) => page.id)).toEqual(
      matchingPages
        .filter((page) => page.platform !== Platform.basalam)
        .sort((left, right) => left.platform.localeCompare(right.platform))
        .map((page) => page.id),
    );
    expect(searchResults.every((page) => page.reviewCount === 0)).toBe(true);
  }, 30_000);
});
