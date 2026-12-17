import { SupportTicketCategory } from "@prisma/client";
import { createSupportTicket, SupportWorkflowError } from "@/features/support/workflow";
import { formError, formResponse, readFormFields } from "@/lib/auth/http";
import { requireRole, requireSameOrigin } from "@/lib/auth/guards";

function optionalId(value: string | undefined): number | undefined | null {
  if (value === undefined || value === "") {
    return undefined;
  }
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function POST(request: Request) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const guard = await requireRole(request, ["buyer", "seller"]);
  if (!guard.ok) {
    return guard.response;
  }

  const fields = await readFormFields(request);
  const subject = fields.subject?.trim() ?? "";
  const body = fields.body?.trim() ?? "";
  const category = Object.values(SupportTicketCategory).find(
    (value) => value === fields.category,
  );
  const pageId = optionalId(fields.page_id);
  const reviewId = optionalId(fields.review_id);
  const claimId = optionalId(fields.claim_id);
  if (
    subject.length < 1 ||
    subject.length > 120 ||
    body.length < 3 ||
    body.length > 2000 ||
    !category ||
    pageId === null ||
    reviewId === null ||
    claimId === null
  ) {
    return formError(request, 422, "invalid_support_ticket", "/support/new");
  }

  try {
    const ticketId = await createSupportTicket({
      userId: guard.session.userId,
      subject,
      body,
      category,
      context: {
        ...(pageId !== undefined ? { pageId } : {}),
        ...(reviewId !== undefined ? { reviewId } : {}),
        ...(claimId !== undefined ? { claimId } : {}),
      },
    });
    return formResponse(
      request,
      201,
      "support_ticket_created",
      `/support/${ticketId}`,
    );
  } catch (error) {
    if (error instanceof SupportWorkflowError) {
      return formError(request, error.status, error.code, "/support/new");
    }
    throw error;
  }
}
