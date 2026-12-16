import {
  formError,
  formResponse,
  readFormFields,
} from "@/lib/auth/http";
import { consumeVerificationToken } from "@/lib/auth/email-tokens";
import { requireFullSession, requireSameOrigin } from "@/lib/auth/guards";

export async function POST(request: Request) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const guard = await requireFullSession(request);
  if (!guard.ok) {
    return guard.response;
  }

  const fields = await readFormFields(request);
  const token = fields.token ?? "";
  if (!token) {
    return formError(request, 400, "invalid_or_expired_token", "/verify-email");
  }

  const verified = await consumeVerificationToken(
    guard.session.userId,
    token,
  );
  if (!verified) {
    return formError(request, 400, "invalid_or_expired_token", "/verify-email");
  }

  return formResponse(request, 200, "email_verified", "/profile");
}
