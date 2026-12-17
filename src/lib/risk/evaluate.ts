import { Prisma, PrismaClient, ReviewStatus } from "@prisma/client";
import type {
  RiskAssessment,
  RiskReasonCode,
  RiskReviewRecord,
  RiskSubject,
} from "@/lib/risk/signals";
import { evaluateReviewRisk, RISK_SCORING_VERSION } from "@/lib/risk/signals";

type RiskDatabase = PrismaClient | Prisma.TransactionClient;

const DAY_MS = 24 * 60 * 60 * 1000;

const manualReviewActions = [
  "review_hidden",
  "review_restored",
  "review_score_approved",
  "review_score_released",
  "review_risk_released",
];

export async function evaluateRiskFromDatabase(
  client: RiskDatabase,
  subject: RiskSubject,
): Promise<RiskAssessment> {
  const records = await client.review.findMany({
    where: {
      status: { not: ReviewStatus.hidden },
      OR: [
        {
          pageId: subject.pageId,
          createdAt: { gte: new Date(subject.assessmentAt.getTime() - DAY_MS) },
        },
        { userId: subject.userId },
        {
          createdAt: {
            gte: new Date(subject.assessmentAt.getTime() - 30 * DAY_MS),
          },
        },
      ],
    },
    select: {
      id: true,
      userId: true,
      pageId: true,
      rating: true,
      outcome: true,
      body: true,
      status: true,
      createdAt: true,
      proofVerifiedAt: true,
      scoreApprovedAt: true,
      user: { select: { createdAt: true } },
    },
  });

  const riskRecords: RiskReviewRecord[] = records.map((record) => ({
    id: record.id,
    userId: record.userId,
    pageId: record.pageId,
    rating: record.rating,
    outcome: record.outcome,
    body: record.body,
    status: record.status,
    createdAt: record.createdAt,
    userCreatedAt: record.user.createdAt,
    proofVerifiedAt: record.proofVerifiedAt,
    scoreApprovedAt: record.scoreApprovedAt,
  }));
  if (!riskRecords.some((record) => record.id === subject.id)) {
    riskRecords.push(subject);
  }

  return evaluateReviewRisk(subject, riskRecords);
}

export async function hasManualReviewDecision(
  client: RiskDatabase,
  reviewId: number,
): Promise<boolean> {
  const action = await client.adminAction.findFirst({
    where: {
      targetType: "review",
      targetId: reviewId,
      action: { in: manualReviewActions },
    },
    select: { id: true },
  });
  return action !== null;
}

export async function persistReviewRisk(
  client: RiskDatabase,
  {
    reviewId,
    assessment,
    assessedAt,
    previousStatus,
    previousHeldFromScore,
    preserveState = false,
  }: {
    reviewId: number;
    assessment: RiskAssessment;
    assessedAt: Date;
    previousStatus: RiskSubject["status"];
    previousHeldFromScore: boolean;
    preserveState?: boolean;
  },
): Promise<void> {
  await client.review.update({
    where: { id: reviewId },
    data: {
      riskScore: assessment.score,
      riskReasonCodes: assessment.reasonCodes satisfies Prisma.InputJsonValue,
      riskScoringVersion: RISK_SCORING_VERSION,
      riskAssessedAt: assessedAt,
      ...(preserveState
        ? {}
        : {
            status: assessment.status,
            heldFromScore: assessment.heldFromScore,
            scoreHoldReasons:
              assessment.scoreHoldReasons satisfies Prisma.InputJsonValue,
          }),
    },
  });

  if (preserveState) {
    return;
  }

  const previousState =
    previousStatus === "hidden"
      ? "hidden"
      : previousStatus === "pending"
        ? "quarantined"
        : previousHeldFromScore
          ? "held"
          : "published";
  if (
    previousState === assessment.state &&
    previousStatus === assessment.status &&
    previousHeldFromScore === assessment.heldFromScore
  ) {
    return;
  }

  await client.adminAction.create({
    data: {
      action: "review_risk_state_changed",
      targetType: "review",
      targetId: reviewId,
      reason: `Automated risk scoring v${RISK_SCORING_VERSION}: ${previousState} -> ${assessment.state}; score ${assessment.score}; reasons ${assessment.reasonCodes.join(", ") || "none"}`,
    },
  });
}

export async function rescoreRelatedLiveReviews(
  client: RiskDatabase,
  {
    subject,
    reasonCodes,
    assessedAt,
  }: {
    subject: RiskSubject;
    reasonCodes: RiskReasonCode[];
    assessedAt: Date;
  },
): Promise<void> {
  const relatedIds = new Set<number>();
  const burstTriggered =
    reasonCodes.includes("page_burst") ||
    reasonCodes.includes("new_account_burst");

  if (burstTriggered) {
    const burstReviews = await client.review.findMany({
      where: {
        pageId: subject.pageId,
        status: { not: ReviewStatus.hidden },
        reviewerIsNewAccount: true,
        proofVerifiedAt: null,
        scoreApprovedAt: null,
        createdAt: {
          gte: new Date(assessedAt.getTime() - DAY_MS),
          lte: assessedAt,
        },
      },
      select: { id: true },
    });
    for (const review of burstReviews) {
      relatedIds.add(review.id);
    }
  }

  if (reasonCodes.includes("rapid_account_reviews")) {
    const rapidReviews = await client.review.findMany({
      where: {
        userId: subject.userId,
        status: { not: ReviewStatus.hidden },
        createdAt: {
          gte: new Date(assessedAt.getTime() - 10 * 60 * 1000),
          lte: assessedAt,
        },
      },
      select: { id: true },
    });
    for (const review of rapidReviews) {
      relatedIds.add(review.id);
    }
  }

  if (reasonCodes.includes("extreme_rating_pattern")) {
    const matchingReviews = await client.review.findMany({
      where: {
        userId: subject.userId,
        status: { not: ReviewStatus.hidden },
        OR: [{ createdAt: null }, { createdAt: { lte: assessedAt } }],
      },
      select: { id: true },
    });
    for (const review of matchingReviews) {
      relatedIds.add(review.id);
    }
  }

  relatedIds.delete(subject.id);
  for (const reviewId of relatedIds) {
    const [locked] = await client.$queryRaw<{ id: number }[]>`
      SELECT "id" FROM "reviews" WHERE "id" = ${reviewId} FOR UPDATE
    `;
    if (!locked) {
      continue;
    }
    const review = await client.review.findUnique({
      where: { id: reviewId },
      include: { user: { select: { createdAt: true } } },
    });
    if (!review || review.status === ReviewStatus.hidden) {
      continue;
    }

    const relatedSubject: RiskSubject = {
      id: review.id,
      userId: review.userId,
      pageId: review.pageId,
      rating: review.rating,
      outcome: review.outcome,
      body: review.body,
      status: review.status,
      createdAt: review.createdAt,
      userCreatedAt: review.user.createdAt,
      proofVerifiedAt: review.proofVerifiedAt,
      scoreApprovedAt: review.scoreApprovedAt,
      heldFromScore: review.heldFromScore,
      assessmentAt: assessedAt,
    };
    const assessment = await evaluateRiskFromDatabase(client, relatedSubject);
    const preserveState =
      review.scoreApprovedAt !== null ||
      (await hasManualReviewDecision(client, review.id));
    await persistReviewRisk(client, {
      reviewId,
      assessment,
      assessedAt,
      previousStatus: review.status,
      previousHeldFromScore: review.heldFromScore,
      preserveState,
    });
  }
}
