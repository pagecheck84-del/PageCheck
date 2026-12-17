import {
  authError,
  formError,
  formResponse,
  readFormFields,
} from "@/lib/auth/http";
import { requireRole, requireSameOrigin } from "@/lib/auth/guards";
import {
  sendSupportMessage,
  SupportWorkflowError,
} from "@/features/support/workflow";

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
  const body = (await readFormFields(request)).body?.trim() ?? "";
  if (body.length < 3 || body.length > 2000) {
    return formError(
      request,
      422,
      "invalid_support_message",
      `/support/${ticketId}`,
    );
  }

  try {
    await sendSupportMessage({
      ticketId,
      senderId: guard.session.userId,
      isAdmin: false,
      body,
    });
  } catch (error) {
    if (error instanceof SupportWorkflowError) {
      return formError(
        request,
        error.status,
        error.code,
        `/support/${ticketId}`,
      );
    }
    throw error;
  }
  return formResponse(
    request,
    201,
    "support_message_sent",
    `/support/${ticketId}`,
  );
}
