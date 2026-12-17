import { NextResponse } from "next/server";
import { toggleReplyReaction } from "@/features/ratings/reply-reaction";
import { ReviewActionError } from "@/features/reviews/shared";
import { requireFullSession, requireSameOrigin } from "@/lib/auth/guards";
import { authError, readFormFields } from "@/lib/auth/http";

type RouteContext = { params: Promise<{ replyId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }
  const guard = await requireFullSession(request);
  if (!guard.ok) {
    return guard.response;
  }

  const { replyId: rawId } = await context.params;
  const replyId = Number(rawId);
  if (!Number.isSafeInteger(replyId) || replyId < 1) {
    return authError("Invalid reply ID", 400);
  }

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
    return authError("Invalid reaction", 422);
  }

  try {
    const result = await toggleReplyReaction({
      userId: guard.session.userId,
      replyId,
      value: fields.value === "1" ? 1 : -1,
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ReviewActionError) {
      return authError(error.code, error.status);
    }
    throw error;
  }
}
