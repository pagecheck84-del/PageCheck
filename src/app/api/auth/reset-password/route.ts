import {
  clearSessionCookie,
  formError,
  formResponse,
  readFormFields,
} from "@/lib/auth/http";
import { requireSameOrigin } from "@/lib/auth/guards";
import { consumePasswordResetToken } from "@/lib/auth/password-reset";
import { hashPassword } from "@/lib/auth/crypto";
import { normalizeEmail, validateEmail, validatePasswordPair } from "@/lib/auth/validation";

export async function POST(request: Request) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const fields = await readFormFields(request);
  const email = normalizeEmail(fields.email ?? "");
  const token = fields.token ?? "";
  const password = fields.password ?? "";
  const confirmation = fields.password_confirmation ?? "";

  if (
    !validateEmail(email) ||
    !token ||
    !validatePasswordPair(password, confirmation)
  ) {
    return formError(request, 400, "invalid_reset_details", "/reset-password");
  }

  const passwordHash = await hashPassword(password);
  const reset = await consumePasswordResetToken(email, token, passwordHash);
  if (!reset) {
    return formError(request, 400, "invalid_or_expired_token", "/reset-password");
  }

  return clearSessionCookie(
    formResponse(request, 200, "password_reset", "/login"),
  );
}
