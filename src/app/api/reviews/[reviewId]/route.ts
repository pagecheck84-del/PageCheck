import { Prisma, UserRole } from "@prisma/client";
import { NextResponse } from "next/server";
import { ReviewActionError } from "@/features/reviews/shared";
import { proposeBuyerReviewRevision } from "@/features/reviews/update-revision";
import { requireRole, requireSameOrigin } from "@/lib/auth/guards";
import { authError, formError } from "@/lib/auth/http";
import { validateReviewForm } from "@/lib/reviews/validation";

type RouteContext = { params: Promise<{ reviewId: string }> };

function failureResponse(
  request: Request,
  status: number,
  error: string,
  redirectPath: string,
  fieldErrors?: Record<string, string>,
) {
  if ((request.headers.get("accept") ?? "").includes("application/json")) {
    return NextResponse.json(
      { error, ...(fieldErrors ? { fieldErrors } : {}) },
      { status },
    );
  }
  return formError(request, status, error, redirectPath);
}

export async function PATCH(request: Request, context: RouteContext) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const guard = await requireRole(request, [UserRole.buyer]);
  if (!guard.ok) {
    return guard.response;
  }

  const { reviewId: rawReviewId } = await context.params;
  const reviewId = Number(rawReviewId);
  if (!Number.isSafeInteger(reviewId) || reviewId < 1) {
    return authError("Invalid review ID", 400);
  }
  const formPath = `/my-reviews/${reviewId}/edit`;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch (error) {
    if (error instanceof TypeError) {
      return authError("Invalid form data", 400);
    }
    throw error;
  }

  const validation = validateReviewForm(formData);
  if (!validation.valid) {
    return failureResponse(
      request,
      422,
      "invalid_review",
      formPath,
      validation.errors,
    );
  }

  try {
    await proposeBuyerReviewRevision({
      userId: guard.session.userId,
      reviewId,
      input: validation.value,
      removeProof: validation.removeProof,
    });
  } catch (error) {
    if (error instanceof ReviewActionError) {
      return failureResponse(request, error.status, error.code, formPath);
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return failureResponse(
        request,
        409,
        "review_edit_already_pending",
        formPath,
      );
    }
    throw error;
  }

  return NextResponse.json(
    {
      message: "review_edit_pending",
      redirectTo: "/my-reviews?status=review-edit-pending",
    },
    { status: 201 },
  );
}
