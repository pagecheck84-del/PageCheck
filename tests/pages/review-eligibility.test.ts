import { UserRole } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { canVoteOnPageReviews } from "@/lib/pages/review-eligibility";

const now = new Date("2026-12-17T12:00:00.000Z");

describe("canVoteOnPageReviews", () => {
  it("requires a buyer account at least 24 hours old who does not own the page", () => {
    const eligibleBuyer = {
      id: 4,
      role: UserRole.buyer,
      createdAt: new Date(now.getTime() - 24 * 60 * 60 * 1000),
    };

    expect(canVoteOnPageReviews(eligibleBuyer, null, now)).toBe(true);
    expect(canVoteOnPageReviews(eligibleBuyer, eligibleBuyer.id, now)).toBe(
      false,
    );
    expect(
      canVoteOnPageReviews(
        { ...eligibleBuyer, createdAt: new Date(now.getTime() - 1) },
        null,
        now,
      ),
    ).toBe(false);
    expect(
      canVoteOnPageReviews(
        { ...eligibleBuyer, role: UserRole.seller },
        null,
        now,
      ),
    ).toBe(false);
    expect(canVoteOnPageReviews(null, null, now)).toBe(false);
  });
});
