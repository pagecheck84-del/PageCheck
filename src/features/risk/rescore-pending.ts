import {
  Prisma,
  ReviewRevisionStatus,
  ReviewStatus,
  type PrismaClient,
} from "@prisma/client";
import {
  evaluateRiskFromDatabase,
  hasManualReviewDecision,
  persistReviewRisk,
} from "@/lib/risk/evaluate";
import {
  RISK_SCORING_VERSION,
  type RiskSubject,
} from "@/lib/risk/signals";

type Snapshot = {
  rating: number;
  outcome: string;
  body: string;
  proof_path: string | null;
};

export type RescoreOutcomeCounts = {
  publish: number;
  held: number;
  quarantine: number;
  skipped: number;
};

function createOutcomeCounts(skipped = 0): RescoreOutcomeCounts {
  return { publish: 0, held: 0, quarantine: 0, skipped };
}

function countAssessmentOutcome(
  counts: RescoreOutcomeCounts,
  state: "published" | "held" | "quarantined" | "hidden",
): void {
  switch (state) {
    case "published":
      counts.publish += 1;
      break;
    case "held":
      counts.held += 1;
      break;
    case "quarantined":
      counts.quarantine += 1;
      break;
    case "hidden":
      counts.skipped += 1;
      break;
  }
}

function readSnapshot(value: Prisma.JsonValue): Snapshot {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    typeof value.rating !== "number" ||
    typeof value.outcome !== "string" ||
    typeof value.body !== "string" ||
    (value.proof_path !== null && typeof value.proof_path !== "string")
  ) {
    throw new Error("Pending review revision contains an invalid snapshot");
  }

  return {
    rating: value.rating,
    outcome: value.outcome,
    body: value.body,
    proof_path: value.proof_path,
  };
}

export async function previewPendingReviewRescore(
  client: PrismaClient,
  batchSize = 100,
): Promise<RescoreOutcomeCounts> {
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 500) {
    throw new Error("Risk rescore batch size must be between 1 and 500");
  }

  const [unscorableReviews, alreadyScoredRevisions] = await Promise.all([
    client.review.count({
      where: {
        status: ReviewStatus.pending,
        OR: [
          { riskScoringVersion: { gte: RISK_SCORING_VERSION } },
          {
            submissionEvents: {
              none: { eventType: "review_submitted" },
            },
          },
        ],
      },
    }),
    client.reviewRevision.count({
      where: {
        status: ReviewRevisionStatus.pending,
        riskScoringVersion: { gte: RISK_SCORING_VERSION },
      },
    }),
  ]);
  const counts = createOutcomeCounts(
    unscorableReviews + alreadyScoredRevisions,
  );

  let lastReviewId = 0;
  while (true) {
    const reviews = await client.review.findMany({
      where: {
        id: { gt: lastReviewId },
        status: ReviewStatus.pending,
        riskScoringVersion: { lt: RISK_SCORING_VERSION },
        submissionEvents: {
          some: { eventType: "review_submitted" },
        },
      },
      orderBy: { id: "asc" },
      take: batchSize,
      include: { user: { select: { createdAt: true } } },
    });
    if (reviews.length === 0) {
      break;
    }

    for (const review of reviews) {
      lastReviewId = review.id;
      const submission = await client.reviewSubmissionEvent.findFirst({
        where: {
          reviewId: review.id,
          eventType: "review_submitted",
        },
        orderBy: { createdAt: "asc" },
        select: { createdAt: true },
      });
      const assessedAt = review.createdAt ?? submission?.createdAt;
      if (!assessedAt) {
        throw new Error(`Pending review ${review.id} has no submission timestamp`);
      }

      const subject: RiskSubject = {
        id: review.id,
        userId: review.userId,
        pageId: review.pageId,
        rating: review.rating,
        outcome: review.outcome,
        body: review.body,
        status: review.status,
        createdAt: review.createdAt ?? assessedAt,
        userCreatedAt: review.user.createdAt,
        proofVerifiedAt: review.proofVerifiedAt,
        scoreApprovedAt: review.scoreApprovedAt,
        heldFromScore: review.heldFromScore,
        assessmentAt: assessedAt,
      };
      const assessment = await evaluateRiskFromDatabase(client, subject);
      const preserveState =
        review.scoreApprovedAt !== null ||
        (await hasManualReviewDecision(client, review.id));
      countAssessmentOutcome(
        counts,
        preserveState ? "hidden" : assessment.state,
      );
    }
  }

  let lastRevisionId = 0;
  while (true) {
    const revisions = await client.reviewRevision.findMany({
      where: {
        id: { gt: lastRevisionId },
        status: ReviewRevisionStatus.pending,
        riskScoringVersion: { lt: RISK_SCORING_VERSION },
      },
      orderBy: { id: "asc" },
      take: batchSize,
      include: {
        review: {
          include: { user: { select: { createdAt: true } } },
        },
      },
    });
    if (revisions.length === 0) {
      break;
    }

    for (const revision of revisions) {
      lastRevisionId = revision.id;
      const snapshot = readSnapshot(revision.proposedSnapshot);
      const assessedAt = revision.createdAt;
      if (!assessedAt) {
        throw new Error(
          `Pending review revision ${revision.id} has no submission timestamp`,
        );
      }
      const proofChanged =
        snapshot.proof_path !== revision.review.proofPath;
      const subject: RiskSubject = {
        id: revision.review.id,
        userId: revision.review.userId,
        pageId: revision.review.pageId,
        rating: snapshot.rating,
        outcome: snapshot.outcome,
        body: snapshot.body,
        status: revision.review.status,
        createdAt: revision.review.createdAt ?? assessedAt,
        userCreatedAt: revision.review.user.createdAt,
        proofVerifiedAt: proofChanged
          ? null
          : revision.review.proofVerifiedAt,
        scoreApprovedAt: null,
        heldFromScore: revision.review.heldFromScore,
        assessmentAt: assessedAt,
      };
      const assessment = await evaluateRiskFromDatabase(client, subject);
      countAssessmentOutcome(counts, assessment.state);
    }
  }

  return counts;
}

export async function rescorePendingReviews(
  client: PrismaClient,
  batchSize = 100,
): Promise<{ reviews: number; revisions: number }> {
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 500) {
    throw new Error("Risk rescore batch size must be between 1 and 500");
  }

  let reviewCount = 0;
  let lastReviewId = 0;
  while (true) {
    const reviews = await client.review.findMany({
      where: {
        id: { gt: lastReviewId },
        status: ReviewStatus.pending,
        riskScoringVersion: { lt: RISK_SCORING_VERSION },
        submissionEvents: {
          some: { eventType: "review_submitted" },
        },
      },
      orderBy: { id: "asc" },
      take: batchSize,
      select: { id: true },
    });
    if (reviews.length === 0) {
      break;
    }

    for (const { id } of reviews) {
      lastReviewId = id;
      const processed = await client.$transaction(async (transaction) => {
        const [locked] = await transaction.$queryRaw<{ id: number }[]>`
          SELECT "id" FROM "reviews" WHERE "id" = ${id} FOR UPDATE
        `;
        if (!locked) {
          return false;
        }

        const review = await transaction.review.findUnique({
          where: { id },
          include: { user: { select: { createdAt: true } } },
        });
        if (
          !review ||
          review.status !== ReviewStatus.pending ||
          review.riskScoringVersion >= RISK_SCORING_VERSION
        ) {
          return false;
        }

        const submission = await transaction.reviewSubmissionEvent.findFirst({
          where: { reviewId: id, eventType: "review_submitted" },
          orderBy: { createdAt: "asc" },
          select: { createdAt: true },
        });
        const assessedAt = review.createdAt ?? submission?.createdAt;
        if (!assessedAt) {
          throw new Error(`Pending review ${id} has no submission timestamp`);
        }

        const subject: RiskSubject = {
          id: review.id,
          userId: review.userId,
          pageId: review.pageId,
          rating: review.rating,
          outcome: review.outcome,
          body: review.body,
          status: review.status,
          createdAt: review.createdAt ?? assessedAt,
          userCreatedAt: review.user.createdAt,
          proofVerifiedAt: review.proofVerifiedAt,
          scoreApprovedAt: review.scoreApprovedAt,
          heldFromScore: review.heldFromScore,
          assessmentAt: assessedAt,
        };
        const assessment = await evaluateRiskFromDatabase(
          transaction,
          subject,
        );
        const preserveState =
          review.scoreApprovedAt !== null ||
          (await hasManualReviewDecision(transaction, review.id));
        await persistReviewRisk(transaction, {
          reviewId: review.id,
          assessment,
          assessedAt,
          previousStatus: review.status,
          previousHeldFromScore: review.heldFromScore,
          preserveState,
        });
        return true;
      }, { timeout: 15_000 });
      if (processed) {
        reviewCount += 1;
      }
    }
  }

  let revisionCount = 0;
  let lastRevisionId = 0;
  while (true) {
    const revisions = await client.reviewRevision.findMany({
      where: {
        id: { gt: lastRevisionId },
        status: ReviewRevisionStatus.pending,
        riskScoringVersion: { lt: RISK_SCORING_VERSION },
      },
      orderBy: { id: "asc" },
      take: batchSize,
      include: {
        review: {
          include: { user: { select: { createdAt: true } } },
        },
      },
    });
    if (revisions.length === 0) {
      break;
    }

    for (const revision of revisions) {
      lastRevisionId = revision.id;
      const processed = await client.$transaction(async (transaction) => {
        const [locked] = await transaction.$queryRaw<{ id: number }[]>`
          SELECT "id" FROM "review_revisions" WHERE "id" = ${revision.id} FOR UPDATE
        `;
        if (!locked) {
          return false;
        }

        const current = await transaction.reviewRevision.findUnique({
          where: { id: revision.id },
          include: {
            review: {
              include: { user: { select: { createdAt: true } } },
            },
          },
        });
        if (
          !current ||
          current.status !== ReviewRevisionStatus.pending ||
          current.riskScoringVersion >= RISK_SCORING_VERSION
        ) {
          return false;
        }

        const snapshot = readSnapshot(current.proposedSnapshot);
        const assessedAt = current.createdAt;
        if (!assessedAt) {
          throw new Error(
            `Pending review revision ${current.id} has no submission timestamp`,
          );
        }
        const proofChanged =
          snapshot.proof_path !== current.review.proofPath;
        const subject: RiskSubject = {
          id: current.review.id,
          userId: current.review.userId,
          pageId: current.review.pageId,
          rating: snapshot.rating,
          outcome: snapshot.outcome,
          body: snapshot.body,
          status: current.review.status,
          createdAt: current.review.createdAt ?? assessedAt,
          userCreatedAt: current.review.user.createdAt,
          proofVerifiedAt: proofChanged
            ? null
            : current.review.proofVerifiedAt,
          scoreApprovedAt: null,
          heldFromScore: current.review.heldFromScore,
          assessmentAt: assessedAt,
        };
        const assessment = await evaluateRiskFromDatabase(
          transaction,
          subject,
        );
        await transaction.reviewRevision.update({
          where: { id: current.id },
          data: {
            riskScore: assessment.score,
            riskReasonCodes: assessment.reasonCodes,
            riskScoringVersion: RISK_SCORING_VERSION,
            riskAssessedAt: assessedAt,
          },
        });
        return true;
      }, { timeout: 15_000 });
      if (processed) {
        revisionCount += 1;
      }
    }
  }

  return { reviews: reviewCount, revisions: revisionCount };
}
