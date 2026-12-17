import {
  formError,
  formResponse,
  requestBaseUrl,
  requestIp,
} from "@/lib/auth/http";
import { issueVerificationToken } from "@/lib/auth/email-tokens";
import { requireFullSession, requireSameOrigin } from "@/lib/auth/guards";
import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { verificationMessage } from "@/lib/mail/messages";
import {
  getMailTransport,
  MailDeliveryError,
  MailTransportConfigurationError,
  MailTransportUnavailableError,
  sendMail,
} from "@/lib/mail/transport";
import { prisma } from "@/lib/db";

export async function POST(request: Request) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const guard = await requireFullSession(request);
  if (!guard.ok) {
    return guard.response;
  }

  const rateLimit = await consumeRateLimit(
    "verification-resend",
    requestIp(request),
    6,
    60 * 1000,
  );
  if (!rateLimit.allowed) {
    return formError(request, 429, "too_many_requests", "/verify-email");
  }

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: guard.session.userId },
    select: { id: true, email: true, emailVerifiedAt: true },
  });

  if (user.emailVerifiedAt) {
    return formResponse(request, 200, "email_already_verified", "/profile");
  }

  let transport;
  try {
    transport = getMailTransport();
  } catch (error) {
    if (
      error instanceof MailTransportUnavailableError ||
      error instanceof MailTransportConfigurationError
    ) {
      console.error("Email verification transport is unavailable");
      return formError(request, 503, "email_unavailable", "/verify-email");
    }
    throw error;
  }

  const token = await issueVerificationToken(user.id);
  try {
    await sendMail(
      verificationMessage(user.email, requestBaseUrl(request), token),
      transport,
    );
  } catch (error) {
    if (!(error instanceof MailDeliveryError)) {
      throw error;
    }
    console.error("Verification email delivery failed");
    return formError(request, 503, "email_delivery_failed", "/verify-email");
  }

  return formResponse(request, 200, "verification_link_sent", "/verify-email");
}
