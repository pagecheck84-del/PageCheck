import {
  formError,
  formResponse,
  readFormFields,
} from "@/lib/auth/http";
import { requireFullSession, requireSameOrigin } from "@/lib/auth/guards";
import { revokeSession } from "@/lib/auth/session";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const guard = await requireFullSession(request);
  if (!guard.ok) {
    return guard.response;
  }

  await readFormFields(request);
  const { id } = await context.params;
  if (!/^[\w-]{1,30}$/.test(id) || id === guard.session.id) {
    return formError(request, 400, "invalid_session", "/profile/sessions");
  }

  const revoked = await revokeSession(guard.session.userId, id);
  return revoked
    ? formResponse(request, 200, "session_revoked", "/profile/sessions")
    : formError(request, 404, "session_not_found", "/profile/sessions");
}
