import { authError, formError, formResponse, readFormFields } from "@/lib/auth/http";
import { requireAdmin, requireSameOrigin } from "@/lib/auth/guards";
import {
  changeSupportTicketStatus,
  SupportWorkflowError,
} from "@/features/support/workflow";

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
  const ticketId = Number(rawId);
  if (!Number.isSafeInteger(ticketId) || ticketId < 1) {
    return authError("Invalid support ticket ID", 400);
  }
  const action = (await readFormFields(request)).action;
  if (action !== "close" && action !== "reopen") {
    return formError(
      request,
      422,
      "invalid_support_status_action",
      `/admin/support/${ticketId}`,
    );
  }

  try {
    await changeSupportTicketStatus({
      ticketId,
      adminId: guard.session.userId,
      action,
    });
  } catch (error) {
    if (error instanceof SupportWorkflowError) {
      return formError(
        request,
        error.status,
        error.code,
        `/admin/support/${ticketId}`,
      );
    }
    throw error;
  }
  return formResponse(
    request,
    200,
    `support_ticket_${action === "close" ? "closed" : "reopened"}`,
    `/admin/support/${ticketId}`,
  );
}
