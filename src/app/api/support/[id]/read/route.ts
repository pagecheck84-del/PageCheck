import { authError, authSuccess } from "@/lib/auth/http";
import { requireRole, requireSameOrigin } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { markAdminMessagesRead } from "@/lib/support";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const guard = await requireRole(request, ["buyer", "seller"]);
  if (!guard.ok) {
    return guard.response;
  }

  const { id: rawId } = await context.params;
  const ticketId = Number(rawId);
  if (!Number.isSafeInteger(ticketId) || ticketId < 1) {
    return authError("Invalid support ticket ID", 400);
  }

  const ticket = await prisma.supportTicket.findFirst({
    where: { id: ticketId, userId: guard.session.userId },
    select: { id: true },
  });
  if (!ticket) {
    return authError("Support ticket not found", 404);
  }

  await markAdminMessagesRead(ticket.id, false);
  return authSuccess("Support replies marked as read");
}
