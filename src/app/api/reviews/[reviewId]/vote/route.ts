import { NextResponse } from "next/server";
import { mutateReviewVote } from "@/features/ratings/vote";
import { ReviewActionError } from "@/features/reviews/shared";
import { requireRole, requireSameOrigin } from "@/lib/auth/guards";
import { authError, readFormFields } from "@/lib/auth/http";
import { UserRole } from "@prisma/client";

type RouteContext = { params: Promise<{ reviewId: string }> };

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

async function routeVote(request: Request, context: RouteContext, remove: boolean) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }
  const guard = await requireRole(request, [UserRole.buyer]);
  if (!guard.ok) {
    return guard.response;
  }

  const { reviewId: rawId } = await context.params;
  const reviewId = parseId(rawId);
  if (!reviewId) {
    return authError("Invalid review ID", 400);
  }

  let value: 1 | -1 | undefined;
  if (!remove) {
    let fields: Record<string, string>;
    try {
      fields = await readFormFields(request);
    } catch (error) {
      if (error instanceof TypeError || error instanceof SyntaxError) {
        return authError("Invalid request body", 400);
      }
      throw error;
    }
    if (fields.value !== "1" && fields.value !== "-1") {
      return authError("Invalid vote", 422);
    }
    value = fields.value === "1" ? 1 : -1;
  }

  try {
    const result = await mutateReviewVote({
      userId: guard.session.userId,
      reviewId,
      value,
      remove,
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ReviewActionError) {
      return authError(error.code, error.status);
    }
    throw error;
  }
}

export async function POST(request: Request, context: RouteContext) {
  return routeVote(request, context, false);
}

export async function DELETE(request: Request, context: RouteContext) {
  return routeVote(request, context, true);
}
