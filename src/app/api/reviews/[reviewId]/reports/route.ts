import { NextResponse } from "next/server";
import {
  isReportReasonCode,
  submitReviewReport,
} from "@/features/moderation/report";
import { ReviewActionError } from "@/features/reviews/shared";
import { requireRole, requireSameOrigin } from "@/lib/auth/guards";
import { authError, formError, formResponse, readFormFields } from "@/lib/auth/http";
import { prisma } from "@/lib/db";
import { UserRole } from "@prisma/client";

type RouteContext = { params: Promise<{ reviewId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }
  const guard = await requireRole(request, [UserRole.buyer]);
  if (!guard.ok) {
    return guard.response;
  }

  const { reviewId: rawId } = await context.params;
  const reviewId = Number(rawId);
  if (!Number.isSafeInteger(reviewId) || reviewId < 1) {
    return authError("Invalid review ID", 400);
  }
  const target = await prisma.review.findUnique({
    where: { id: reviewId },
    select: { page: { select: { platform: true, handle: true } } },
  });
  const redirectPath = target
    ? `/pages/${target.page.platform}/${encodeURIComponent(target.page.handle)}`
    : "/";

  let fields: Record<string, string>;
  try {
    fields = await readFormFields(request);
  } catch (error) {
    if (error instanceof TypeError || error instanceof SyntaxError) {
      return authError("Invalid request body", 400);
    }
    throw error;
  }
  const reasonCode = fields.reason_code ?? "";
  if (!isReportReasonCode(reasonCode)) {
    return formError(
      request,
      422,
      "invalid_report_reason",
      redirectPath,
    );
  }

  try {
    const result = await submitReviewReport({
      userId: guard.session.userId,
      reviewId,
      reasonCode,
      details: fields.details ?? "",
    });

    if ((request.headers.get("accept") ?? "").includes("application/json")) {
      return NextResponse.json(
        { message: "report_submitted", clustered: result.clustered },
        { status: 201 },
      );
    }
    return formResponse(request, 201, "report_submitted", result.redirectPath);
  } catch (error) {
    if (error instanceof ReviewActionError) {
      if ((request.headers.get("accept") ?? "").includes("application/json")) {
        return authError(error.code, error.status);
      }
      return formError(
        request,
        error.status,
        error.code,
        redirectPath,
      );
    }
    throw error;
  }
}
