import { Prisma, UserRole } from "@prisma/client";
import { NextResponse } from "next/server";
import { createBuyerReview } from "@/features/reviews/create";
import { ReviewActionError } from "@/features/reviews/shared";
import { requireRole, requireSameOrigin } from "@/lib/auth/guards";
import { authError, formError } from "@/lib/auth/http";
import { validateReviewForm } from "@/lib/reviews/validation";

type RouteContext = { params: Promise<{ pageId: string }> };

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

export async function POST(request: Request, context: RouteContext) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const guard = await requireRole(request, [UserRole.buyer]);
  if (!guard.ok) {
    return guard.response;
  }

  const { pageId: rawPageId } = await context.params;
  const pageId = Number(rawPageId);
  if (!Number.isSafeInteger(pageId) || pageId < 1) {
    return authError("Invalid page ID", 400);
  }
  const formPath = `/pages/${pageId}/reviews/create`;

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

  let review: Awaited<ReturnType<typeof createBuyerReview>>;
  try {
    review = await createBuyerReview({
      userId: guard.session.userId,
      pageId,
      input: validation.value,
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
        "review_already_submitted",
        formPath,
      );
    }
    throw error;
  }

  return NextResponse.json(
    {
      message:
        review.status === "pending"
          ? "review_quarantined"
          : review.heldFromScore
            ? "review_held_from_score"
            : "review_published",
      redirectTo:
        review.status === "pending"
          ? "/my-reviews?status=review-quarantined"
          : review.heldFromScore
            ? "/my-reviews?status=review-held-from-score"
            : "/my-reviews?status=review-published",
    },
    { status: 201 },
  );
}
