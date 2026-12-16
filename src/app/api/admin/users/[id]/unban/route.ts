import { authError, formError, formResponse, readFormFields } from "@/lib/auth/http";
import { requireAdmin, requireSameOrigin } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const guard = await requireAdmin(request);
  if (!guard.ok) {
    return guard.response;
  }

  const { id: rawId } = await context.params;
  const userId = Number(rawId);
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return authError("Invalid user ID", 400);
  }

  const fields = await readFormFields(request);
  const reason = fields.reason?.trim() ?? "";
  if (!reason || reason.length > 1000) {
    return formError(request, 400, "invalid_reason", `/admin/users/${userId}`);
  }

  await prisma.$transaction(async (transaction) => {
    const user = await transaction.user.update({
      where: { id: userId },
      data: { bannedAt: null, banReason: null },
      select: { id: true },
    });

    await transaction.adminAction.create({
      data: {
        adminId: guard.session.userId,
        action: "user_unbanned",
        targetType: "user",
        targetId: user.id,
        reason,
      },
    });
  });

  return formResponse(request, 200, "user_unbanned", `/admin/users/${userId}`);
}
