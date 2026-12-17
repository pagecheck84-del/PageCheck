import { describe, expect, it } from "vitest";
import {
  evaluateReviewRisk,
  normalizePersianText,
  normalizeReviewBody,
  riskDisposition,
  RISK_WEIGHTS,
  type RiskReviewRecord,
  type RiskSubject,
} from "@/lib/risk/signals";

const now = new Date("2026-12-17T12:00:00.000Z");
const longBody =
  "این یک متن معمولی و بلند برای بررسی تجربه خرید از فروشگاه آنلاین است.";

function record(
  overrides: Partial<RiskReviewRecord> = {},
): RiskReviewRecord {
  return {
    id: 1,
    userId: 1,
    pageId: 1,
    rating: 4,
    outcome: "different_from_photos",
    body: longBody,
    status: "published",
    createdAt: now,
    userCreatedAt: new Date(now.getTime() - 10 * 86_400_000),
    proofVerifiedAt: null,
    scoreApprovedAt: null,
    ...overrides,
  };
}

function assess(
  overrides: Partial<RiskSubject> = {},
  context: RiskReviewRecord[] = [],
) {
  const subject: RiskSubject = {
    ...record(),
    assessmentAt: now,
    heldFromScore: false,
    ...overrides,
  };
  return evaluateReviewRisk(subject, [subject, ...context]);
}

describe("risk scoring parity and normalization", () => {
  it("preserves each configured Laravel signal weight", () => {
    expect(RISK_WEIGHTS).toEqual({
      young_account: 15,
      page_burst: 45,
      new_account_burst: 45,
      severe_unverified_proof: 50,
      rating_outcome_mismatch: 25,
      near_duplicate: 35,
      links_or_contact: 20,
      insulting_language: 25,
      short_severe_review: 15,
      rapid_account_reviews: 60,
      extreme_rating_pattern: 30,
      shared_young_ip: 30,
    });
  });

  it("scores young-account, proof, and rating mismatch signals", () => {
    expect(
      assess({
        userCreatedAt: new Date(now.getTime() - 2 * 86_400_000),
      }).reasonCodes,
    ).toContain("young_account");
    expect(
      assess({ outcome: "scam" }).reasonCodes,
    ).toContain("severe_unverified_proof");
    expect(
      assess({ rating: 1, outcome: "as_expected" }).reasonCodes,
    ).toContain("rating_outcome_mismatch");
  });

  it("detects page bursts and new-account bursts at their configured counts", () => {
    const pageReviews = Array.from({ length: 4 }, (_, index) =>
      record({
        id: index + 2,
        userId: index + 2,
        createdAt: new Date(now.getTime() - index * 60_000),
      }),
    );
    expect(assess({}, pageReviews).reasonCodes).toContain("page_burst");

    const freshReviews = Array.from({ length: 2 }, (_, index) => {
      const createdAt = new Date(now.getTime() - index * 60_000);
      return record({
        id: index + 10,
        userId: index + 10,
        body: "متن کوتاه",
        createdAt,
        userCreatedAt: new Date(createdAt.getTime() - 60 * 60 * 1000),
      });
    });
    expect(
      assess(
        { userCreatedAt: new Date(now.getTime() - 60 * 60 * 1000) },
        freshReviews,
      ).reasonCodes,
    ).toContain("new_account_burst");
  });

  it("normalizes Persian variants before duplicate and insult checks", () => {
    expect(normalizePersianText("ي ك ۱۲٣\u200cمتن")).toBe("ی ک 123 متن");
    expect(
      normalizeReviewBody("تجربه‌ی خريد از فروشگاه خوب بود و كالا رسيد."),
    ).toBe(
      normalizeReviewBody("تجربه ی خرید از فروشگاه خوب بود و کالا رسید."),
    );

    const other = record({
      id: 2,
      userId: 2,
      body: "تجربه‌ی خرید از فروشگاه خوب بود و کالا به‌موقع رسید.",
    });
    expect(
      assess(
        {
          body: "تجربه ی خريد از فروشگاه خوب بود و كالا به موقع رسيد.",
        },
        [other],
      ).reasonCodes,
    ).toContain("near_duplicate");
    expect(assess({ body: `این واژه‌ی بی‌شعور نباید باشد؛ ${longBody}` }).reasonCodes).toContain(
      "insulting_language",
    );
  });

  it("detects links, short severe reports, rapid reviews, and extreme ratings", () => {
    expect(assess({ body: `مراجعه کنید example.com ${longBody}` }).reasonCodes).toContain(
      "links_or_contact",
    );
    expect(
      assess({ outcome: "not_delivered", body: "بسته نرسید." }).reasonCodes,
    ).toEqual(
      expect.arrayContaining([
        "severe_unverified_proof",
        "short_severe_review",
      ]),
    );

    const rapid = [
      record({ id: 2, pageId: 2, createdAt: new Date(now.getTime() - 60_000) }),
      record({ id: 3, pageId: 3, createdAt: new Date(now.getTime() - 120_000) }),
    ];
    expect(assess({}, rapid).reasonCodes).toContain("rapid_account_reviews");

    const extreme = [
      record({
        id: 2,
        rating: 1,
        outcome: "late",
        createdAt: new Date(now.getTime() - 20 * 86_400_000),
      }),
      record({
        id: 3,
        rating: 1,
        outcome: "late",
        createdAt: new Date(now.getTime() - 10 * 86_400_000),
      }),
    ];
    expect(
      assess({ rating: 1, outcome: "late" }, extreme).reasonCodes,
    ).toContain("extreme_rating_pattern");
  });

  it("uses only records available at assessment time and keeps IP clustering disabled", () => {
    const laterReview = record({
      id: 2,
      pageId: 1,
      createdAt: new Date(now.getTime() + 1),
    });
    const result = assess({}, [laterReview]);
    expect(result.reasonCodes).not.toContain("page_burst");
    expect(result.reasonCodes).not.toContain("shared_young_ip");
  });

  it("holds at 30, quarantines at 60, and preserves approval and hidden state", () => {
    expect(riskDisposition(29, false, "published", false)).toMatchObject({
      status: "published",
      heldFromScore: false,
      state: "published",
    });
    expect(riskDisposition(30, false, "published", false)).toMatchObject({
      status: "published",
      heldFromScore: true,
      state: "held",
    });
    expect(riskDisposition(59, false, "published", false)).toMatchObject({
      status: "published",
      heldFromScore: true,
      state: "held",
    });
    expect(riskDisposition(60, false, "published", false)).toMatchObject({
      status: "pending",
      heldFromScore: true,
      state: "quarantined",
    });
    expect(riskDisposition(60, true, "published", false)).toMatchObject({
      status: "published",
      heldFromScore: false,
      state: "published",
    });
    expect(riskDisposition(60, false, "hidden", true)).toMatchObject({
      status: "hidden",
      heldFromScore: true,
      state: "hidden",
    });
  });
});
