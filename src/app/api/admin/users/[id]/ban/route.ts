import { authError, formError, formResponse, readFormFields } from "@/lib/auth/http";
import { requireAdmin, requireSameOrigin } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { rotateRememberToken } from "@/lib/auth/user-actions";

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

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true },
  });
  if (!target) {
    return authError("User not found", 404);
  }
  if (target.id === guard.session.userId || target.role === "admin") {
    return authError("Forbidden", 403);
  }

  const fields = await readFormFields(request);
  const reason = fields.reason?.trim() ?? "";
  if (!reason || reason.length > 1000) {
    return formError(request, 400, "invalid_reason", `/admin/users/${userId}`);
  }

  const now = new Date();
  await prisma.$transaction(async (transaction) => {
    const user = await transaction.user.update({
      where: { id: userId },
      data: {
        bannedAt: now,
        banReason: reason,
        rememberToken: rotateRememberToken(),
      },
      select: { id: true },
    });

    await transaction.authSession.deleteMany({ where: { userId: user.id } });
    await transaction.adminAction.create({
      data: {
        adminId: guard.session.userId,
        action: "user_banned",
        targetType: "user",
        targetId: user.id,
        reason,
      },
    });
  });

  return formResponse(request, 200, "user_banned", `/admin/users/${userId}`);
}
