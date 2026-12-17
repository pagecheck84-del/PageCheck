import { ReportStatus, ReviewStatus } from "@prisma/client";
import { requireAdmin, requireSameOrigin } from "@/lib/auth/guards";
import { authError, formError, formResponse, readFormFields } from "@/lib/auth/http";
import { prisma } from "@/lib/db";

type RouteContext = { params: Promise<{ reportId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }
  const guard = await requireAdmin(request);
  if (!guard.ok) {
    return guard.response;
  }

  const { reportId: rawId } = await context.params;
  const reportId = Number(rawId);
  if (!Number.isSafeInteger(reportId) || reportId < 1) {
    return authError("Invalid report ID", 400);
  }
  const fields = await readFormFields(request);
  const action = fields.action;
  const adminNote = fields.admin_note?.trim() ?? "";
  const hideReview = fields.hide_review === "1";
  const hideReason = fields.hide_reason?.trim() ?? "";
  if (
    (action !== "resolve" && action !== "dismiss") ||
    adminNote.length > 1000 ||
    (hideReview &&
      (action !== "resolve" || !hideReason || hideReason.length > 1000))
  ) {
    return formError(request, 422, "invalid_report_action", "/admin/review-risk");
  }

  const now = new Date();
  const result = await prisma.$transaction(async (transaction) => {
    const [locked] = await transaction.$queryRaw<{ id: number }[]>`
      SELECT "id" FROM "reports" WHERE "id" = ${reportId} FOR UPDATE
    `;
    if (!locked) {
      return "not_found";
    }

    const report = await transaction.report.findUnique({
      where: { id: reportId },
      select: { id: true, reviewId: true, status: true },
    });
    if (!report) {
      return "not_found";
    }
    if (report.status !== ReportStatus.open) {
      return "already_decided";
    }

    const nextStatus =
      action === "resolve" ? ReportStatus.resolved : ReportStatus.dismissed;
    await transaction.report.update({
      where: { id: reportId },
      data: {
        status: nextStatus,
        adminNote: adminNote || null,
        updatedAt: now,
      },
    });
    await transaction.adminAction.create({
      data: {
        adminId: guard.session.userId,
        action: action === "resolve" ? "report_resolved" : "report_dismissed",
        targetType: "report",
        targetId: reportId,
        reason: adminNote || null,
        createdAt: now,
      },
    });

    if (hideReview) {
      const [reviewLock] = await transaction.$queryRaw<
        { id: number; status: string }[]
      >`
        SELECT "id", "status"::text AS status
        FROM "reviews"
        WHERE "id" = ${report.reviewId}
        FOR UPDATE
      `;
      if (!reviewLock) {
        throw new Error(`Report ${reportId} references a missing review`);
      }
      if (reviewLock.status !== ReviewStatus.hidden) {
        await transaction.review.update({
          where: { id: report.reviewId },
          data: {
            status: ReviewStatus.hidden,
            hiddenReason: hideReason,
          },
        });
        await transaction.adminAction.create({
          data: {
            adminId: guard.session.userId,
            action: "review_hidden",
            targetType: "review",
            targetId: report.reviewId,
            reason: hideReason,
            createdAt: now,
          },
        });
      }

      const openReports = await transaction.report.findMany({
        where: {
          reviewId: report.reviewId,
          status: ReportStatus.open,
          id: { not: reportId },
        },
        select: { id: true },
      });
      await transaction.report.updateMany({
        where: {
          reviewId: report.reviewId,
          status: ReportStatus.open,
          id: { not: reportId },
        },
        data: {
          status: ReportStatus.resolved,
          adminNote: hideReason,
          updatedAt: now,
        },
      });
      for (const openReport of openReports) {
        await transaction.adminAction.create({
          data: {
            adminId: guard.session.userId,
            action: "report_resolved",
            targetType: "report",
            targetId: openReport.id,
            reason: hideReason,
            createdAt: now,
          },
        });
      }
    }
    return action === "resolve" ? "resolved" : "dismissed";
  }, { timeout: 15_000 });

  if (result === "not_found") {
    return authError("Report not found", 404);
  }
  if (result === "already_decided") {
    return formError(request, 409, "report_already_decided", "/admin/review-risk");
  }
  return formResponse(request, 200, `report_${result}`, "/admin/review-risk");
}
