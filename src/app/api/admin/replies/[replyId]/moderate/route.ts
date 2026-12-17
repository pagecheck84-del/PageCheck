import { requireAdmin, requireSameOrigin } from "@/lib/auth/guards";
import { authError, formError, formResponse, readFormFields } from "@/lib/auth/http";
import { prisma } from "@/lib/db";

type RouteContext = { params: Promise<{ replyId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }
  const guard = await requireAdmin(request);
  if (!guard.ok) {
    return guard.response;
  }

  const { replyId: rawId } = await context.params;
  const replyId = Number(rawId);
  if (!Number.isSafeInteger(replyId) || replyId < 1) {
    return authError("Invalid reply ID", 400);
  }
  const fields = await readFormFields(request);
  const action = fields.action;
  const reason = fields.reason?.trim() ?? "";
  if (
    (action !== "hide" && action !== "restore") ||
    !reason ||
    reason.length > 1000
  ) {
    return formError(request, 422, "invalid_moderation_action", "/admin/reviews");
  }

  const now = new Date();
  const result = await prisma.$transaction(async (transaction) => {
    const [reply] = await transaction.$queryRaw<
      { id: number; status: string }[]
    >`
      SELECT "id", "status"
      FROM "review_replies"
      WHERE "id" = ${replyId}
      FOR UPDATE
    `;
    if (!reply) {
      return "not_found";
    }

    if (action === "hide" && reply.status === "hidden") {
      return "already_hidden";
    }
    if (action === "restore" && reply.status !== "hidden") {
      return "not_hidden";
    }

    await transaction.reviewReply.update({
      where: { id: replyId },
      data: {
        status: action === "hide" ? "hidden" : "published",
        hiddenReason: action === "hide" ? reason : null,
        updatedAt: now,
      },
    });
    await transaction.adminAction.create({
      data: {
        adminId: guard.session.userId,
        action: action === "hide" ? "reply_hidden" : "reply_restored",
        targetType: "review_reply",
        targetId: replyId,
        reason,
        createdAt: now,
      },
    });
    return action;
  });

  if (result === "not_found") {
    return authError("Reply not found", 404);
  }
  if (result === "already_hidden") {
    return formError(request, 409, "reply_already_hidden", "/admin/reviews");
  }
  if (result === "not_hidden") {
    return formError(request, 409, "reply_not_hidden", "/admin/reviews");
  }
  return formResponse(
    request,
    200,
    result === "hide" ? "reply_hidden" : "reply_restored",
    "/admin/reviews",
  );
}
