import { ReviewRevisionStatus, ReviewStatus, type PrismaClient } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { previewPendingReviewRescore } from "@/features/risk/rescore-pending";
import type { RiskAssessment } from "@/lib/risk/signals";

const riskMocks = vi.hoisted(() => ({
  evaluate: vi.fn(),
  hasManualDecision: vi.fn(),
  persist: vi.fn(),
}));

vi.mock("@/lib/risk/evaluate", () => ({
  evaluateRiskFromDatabase: riskMocks.evaluate,
  hasManualReviewDecision: riskMocks.hasManualDecision,
  persistReviewRisk: riskMocks.persist,
}));

function assessment(state: RiskAssessment["state"]): RiskAssessment {
  const status =
    state === "quarantined"
      ? ReviewStatus.pending
      : state === "hidden"
        ? ReviewStatus.hidden
        : ReviewStatus.published;
  return {
    score: 0,
    reasonCodes: [],
    status,
    heldFromScore: state === "held",
    scoreHoldReasons: [],
    state,
  };
}

describe("pending review risk rescore preview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("counts dispositions and skipped items without invoking any write path", async () => {
    const submittedAt = new Date("2026-10-01T10:00:00.000Z");
    const review = (id: number) => ({
      id,
      userId: id,
      pageId: id,
      rating: 4,
      outcome: "different_from_photos",
      body: "A sufficiently detailed review for the dry-run test.",
      status: ReviewStatus.pending,
      createdAt: submittedAt,
      proofVerifiedAt: null,
      scoreApprovedAt: null,
      heldFromScore: false,
      user: { createdAt: new Date("2026-09-01T10:00:00.000Z") },
    });
    const reviewFindMany = vi
      .fn()
      .mockResolvedValueOnce([review(1), review(2), review(3)])
      .mockResolvedValueOnce([]);
    const revisionFindMany = vi
      .fn()
      .mockResolvedValueOnce([
        {
          id: 11,
          status: ReviewRevisionStatus.pending,
          proposedSnapshot: {
            rating: 4,
            outcome: "different_from_photos",
            body: "A proposed review revision for the dry-run test.",
            proof_path: null,
          },
          createdAt: submittedAt,
          review: {
            ...review(4),
            proofPath: null,
          },
        },
        {
          id: 12,
          status: ReviewRevisionStatus.pending,
          proposedSnapshot: {
            rating: 4,
            outcome: "different_from_photos",
            body: "A second proposed review revision for the dry-run test.",
            proof_path: null,
          },
          createdAt: submittedAt,
          review: {
            ...review(5),
            status: ReviewStatus.hidden,
            proofPath: null,
          },
        },
      ])
      .mockResolvedValueOnce([]);
    const reviewUpdate = vi.fn();
    const revisionUpdate = vi.fn();
    const transaction = vi.fn();
    const client = {
      review: {
        count: vi.fn().mockResolvedValue(2),
        findMany: reviewFindMany,
        update: reviewUpdate,
      },
      reviewRevision: {
        count: vi.fn().mockResolvedValue(1),
        findMany: revisionFindMany,
        update: revisionUpdate,
      },
      reviewSubmissionEvent: {
        findFirst: vi.fn().mockResolvedValue({ createdAt: submittedAt }),
      },
      $transaction: transaction,
    } as unknown as PrismaClient;

    riskMocks.evaluate
      .mockResolvedValueOnce(assessment("published"))
      .mockResolvedValueOnce(assessment("held"))
      .mockResolvedValueOnce(assessment("quarantined"))
      .mockResolvedValueOnce(assessment("held"))
      .mockResolvedValueOnce(assessment("hidden"));
    riskMocks.hasManualDecision.mockResolvedValue(false);

    await expect(previewPendingReviewRescore(client)).resolves.toEqual({
      publish: 1,
      held: 2,
      quarantine: 1,
      skipped: 4,
    });

    expect(reviewUpdate).not.toHaveBeenCalled();
    expect(revisionUpdate).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
    expect(riskMocks.persist).not.toHaveBeenCalled();
  });
});
