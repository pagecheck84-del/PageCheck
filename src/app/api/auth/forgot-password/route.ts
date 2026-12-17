import {
  formError,
  formResponse,
  readFormFields,
  requestIp,
  requestBaseUrl,
} from "@/lib/auth/http";
import { requireSameOrigin } from "@/lib/auth/guards";
import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { normalizeEmail, validateEmail } from "@/lib/auth/validation";
import {
  issuePasswordResetToken,
  PASSWORD_RESET_EMAIL_COOLDOWN_MS,
  revokePasswordResetToken,
} from "@/lib/auth/password-reset";
import { passwordResetMessage } from "@/lib/mail/messages";
import {
  getMailTransport,
  MailDeliveryError,
  MailTransportConfigurationError,
  MailTransportUnavailableError,
  type MailTransport,
  sendMail,
} from "@/lib/mail/transport";
import { prisma } from "@/lib/db";

const PASSWORD_RESET_IP_LIMIT = 5;
const PASSWORD_RESET_IP_WINDOW_MS = 15 * 60 * 1000;

function genericAcceptedResponse(request: Request) {
  return formResponse(
    request,
    200,
    "If the address is registered, a reset link will be sent.",
    "/forgot-password",
  );
}

export async function POST(request: Request) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const fields = await readFormFields(request);
  const email = normalizeEmail(fields.email ?? "");

  const ipLimit = await consumeRateLimit(
    "password-reset-ip",
    requestIp(request),
    PASSWORD_RESET_IP_LIMIT,
    PASSWORD_RESET_IP_WINDOW_MS,
  );
  const emailLimit = await consumeRateLimit(
    "password-reset-email",
    email,
    1,
    PASSWORD_RESET_EMAIL_COOLDOWN_MS,
  );

  if (!ipLimit.allowed || !emailLimit.allowed) {
    return formError(
      request,
      429,
      "If the address is registered, a reset link will be sent.",
      "/forgot-password",
    );
  }

  let mailTransport: MailTransport;
  try {
    mailTransport = getMailTransport();
  } catch (error) {
    if (
      error instanceof MailTransportUnavailableError ||
      error instanceof MailTransportConfigurationError
    ) {
      console.error("Password reset email transport is unavailable");
      return genericAcceptedResponse(request);
    }
    throw error;
  }

  if (!validateEmail(email)) {
    return genericAcceptedResponse(request);
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { email: true },
  });
  if (user) {
    const token = await issuePasswordResetToken(email);
    try {
      await sendMail(
        passwordResetMessage(email, requestBaseUrl(request), token),
        mailTransport,
      );
    } catch (error) {
      if (!(error instanceof MailDeliveryError)) {
        throw error;
      }
      await revokePasswordResetToken(email, token);
      console.error("Password reset email delivery failed");
    }
  }

  return genericAcceptedResponse(request);
}
