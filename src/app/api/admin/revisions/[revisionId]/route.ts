import {
  Prisma,
  ReviewOutcome,
  ReviewRevisionStatus,
  ReviewStatus,
} from "@prisma/client";
import { evaluateRiskFromDatabase, persistReviewRisk } from "@/lib/risk/evaluate";
import {
  RISK_SCORING_VERSION,
  type RiskSubject,
} from "@/lib/risk/signals";
import { requireAdmin, requireSameOrigin } from "@/lib/auth/guards";
import { authError, formError, formResponse, readFormFields } from "@/lib/auth/http";
import { prisma } from "@/lib/db";

type RouteContext = { params: Promise<{ revisionId: string }> };
type ProposedSnapshot = {
  rating: number;
  outcome: ReviewOutcome;
  body: string;
  amount: number | null;
  purchasedAt: Date | null;
  proofPath: string | null;
};

function parseSnapshot(value: Prisma.JsonValue): ProposedSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const outcome = value.outcome;
  const amount = value.amount;
  const purchasedAt = value.purchased_at;
  const proofPath = value.proof_path;
  if (
    typeof value.rating !== "number" ||
    !Number.isInteger(value.rating) ||
    value.rating < 1 ||
    value.rating > 5 ||
    typeof outcome !== "string" ||
    !Object.values(ReviewOutcome).includes(outcome as ReviewOutcome) ||
    typeof value.body !== "string" ||
    (amount !== null &&
      (typeof amount !== "number" ||
        !Number.isSafeInteger(amount) ||
        amount < 0 ||
        amount > 4_294_967_295)) ||
    (purchasedAt !== null &&
      (typeof purchasedAt !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/u.test(purchasedAt))) ||
    (proofPath !== null && typeof proofPath !== "string")
  ) {
    return null;
  }

  const date =
    typeof purchasedAt === "string"
      ? new Date(`${purchasedAt}T00:00:00.000Z`)
      : null;
  if (date && Number.isNaN(date.getTime())) {
    return null;
  }

  return {
    rating: value.rating,
    outcome: outcome as ReviewOutcome,
    body: value.body,
    amount: amount as number | null,
    purchasedAt: date,
    proofPath: proofPath as string | null,
  };
}

export async function POST(request: Request, context: RouteContext) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }
  const guard = await requireAdmin(request);
  if (!guard.ok) {
    return guard.response;
  }
  const { revisionId: rawId } = await context.params;
  const revisionId = Number(rawId);
  if (!Number.isSafeInteger(revisionId) || revisionId < 1) {
    return authError("Invalid revision ID", 400);
  }

  const fields = await readFormFields(request);
  const action = fields.action;
  const reason = fields.reason?.trim() ?? "";
  const note = fields.admin_note?.trim() ?? "";
  if (
    (action !== "approve" && action !== "reject") ||
    (action === "reject" && (!reason || reason.length > 1000)) ||
    note.length > 1000
  ) {
    return formError(request, 422, "invalid_revision_action", "/admin/review-risk");
  }

  const now = new Date();
  const result = await prisma.$transaction(async (transaction) => {
    const [locked] = await transaction.$queryRaw<{ id: number }[]>`
      SELECT "id" FROM "review_revisions" WHERE "id" = ${revisionId} FOR UPDATE
    `;
    if (!locked) {
      return "not_found";
    }

    const revision = await transaction.reviewRevision.findUnique({
      where: { id: revisionId },
      select: {
        id: true,
        reviewId: true,
        status: true,
        proposedSnapshot: true,
        createdAt: true,
      },
    });
    if (!revision) {
      return "not_found";
    }
    if (revision.status !== ReviewRevisionStatus.pending) {
      return "already_decided";
    }

    const [reviewLock] = await transaction.$queryRaw<
      { id: number; status: string }[]
    >`
      SELECT "id", "status"::text AS status
      FROM "reviews"
      WHERE "id" = ${revision.reviewId}
      FOR UPDATE
    `;
    if (!reviewLock) {
      return "not_found";
    }
    if (reviewLock.status === ReviewStatus.hidden) {
      return "review_not_editable";
    }
    const review = await transaction.review.findUnique({
      where: { id: revision.reviewId },
      include: { user: { select: { createdAt: true } } },
    });
    if (!review) {
      return "not_found";
    }

    if (action === "reject") {
      await transaction.reviewRevision.update({
        where: { id: revisionId },
        data: {
          status: ReviewRevisionStatus.rejected,
          pendingReviewId: null,
          adminId: guard.session.userId,
          adminNote: reason,
          decidedAt: now,
          updatedAt: now,
        },
      });
      await transaction.adminAction.create({
        data: {
          adminId: guard.session.userId,
          action: "review_revision_rejected",
          targetType: "review_revision",
          targetId: revisionId,
          reason,
          createdAt: now,
        },
      });
      return "rejected";
    }

    const snapshot = parseSnapshot(revision.proposedSnapshot);
    if (!snapshot) {
      return "invalid_snapshot";
    }
    const assessmentAt = revision.createdAt ?? now;
    const proofChanged = snapshot.proofPath !== review.proofPath;
    const subject: RiskSubject = {
      id: review.id,
      userId: review.userId,
      pageId: review.pageId,
      rating: snapshot.rating,
      outcome: snapshot.outcome,
      body: snapshot.body,
      status: review.status,
      createdAt: review.createdAt ?? assessmentAt,
      userCreatedAt: review.user.createdAt,
      proofVerifiedAt: proofChanged
        ? null
        : review.proofVerifiedAt,
      scoreApprovedAt: null,
      heldFromScore: review.heldFromScore,
      assessmentAt,
    };
    const assessment = await evaluateRiskFromDatabase(transaction, subject);

    await transaction.review.update({
      where: { id: review.id },
      data: {
        rating: snapshot.rating,
        outcome: snapshot.outcome,
        body: snapshot.body,
        amount:
          snapshot.amount === null ? null : BigInt(snapshot.amount),
        purchasedAt: snapshot.purchasedAt,
        proofPath: snapshot.proofPath,
        editedAt: now,
        ...(proofChanged ? { proofVerifiedAt: null } : {}),
        scoreApprovedAt: null,
        updatedAt: now,
      },
    });
    await persistReviewRisk(transaction, {
      reviewId: review.id,
      assessment,
      assessedAt: assessmentAt,
      previousStatus: review.status,
      previousHeldFromScore: review.heldFromScore,
    });
    await transaction.reviewRevision.update({
      where: { id: revisionId },
      data: {
        status: ReviewRevisionStatus.approved,
        pendingReviewId: null,
        adminId: guard.session.userId,
        adminNote: note || null,
        decidedAt: now,
        riskScore: assessment.score,
        riskReasonCodes: assessment.reasonCodes,
        riskScoringVersion: RISK_SCORING_VERSION,
        riskAssessedAt: assessmentAt,
        updatedAt: now,
      },
    });
    await transaction.adminAction.create({
      data: {
        adminId: guard.session.userId,
        action: "review_revision_approved",
        targetType: "review_revision",
        targetId: revisionId,
        reason: note || "Review revision approved",
        createdAt: now,
      },
    });
    return "approved";
  }, { timeout: 15_000 });

  if (result === "not_found") {
    return authError("Review revision not found", 404);
  }
  if (result === "already_decided" || result === "review_not_editable") {
    return formError(request, 409, result, "/admin/review-risk");
  }
  if (result === "invalid_snapshot") {
    return authError("Review revision snapshot is invalid", 409);
  }
  return formResponse(
    request,
    200,
    result === "approved"
      ? "review_revision_approved"
      : "review_revision_rejected",
    "/admin/review-risk",
  );
}
