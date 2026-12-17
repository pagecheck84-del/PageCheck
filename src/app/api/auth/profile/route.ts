import { Prisma } from "@prisma/client";
import {
  formError,
  formResponse,
  readFormFields,
  requestBaseUrl,
} from "@/lib/auth/http";
import { requireFullSession, requireSameOrigin } from "@/lib/auth/guards";
import { normalizeEmail, validateDisplayName, validateEmail } from "@/lib/auth/validation";
import { prisma } from "@/lib/db";
import { updateUserProfile } from "@/lib/auth/user-actions";
import { verificationMessage } from "@/lib/mail/messages";
import {
  getMailTransport,
  MailDeliveryError,
  MailTransportConfigurationError,
  MailTransportUnavailableError,
  sendMail,
} from "@/lib/mail/transport";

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
  const name = fields.name?.trim() ?? "";
  const email = normalizeEmail(fields.email ?? "");
  if (!validateDisplayName(name) || !validateEmail(email)) {
    return formError(request, 400, "invalid_profile_details", "/profile");
  }

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: guard.session.userId },
    select: { email: true },
  });
  const emailChanged = user.email !== email;

  let transport;
  if (emailChanged) {
    try {
      transport = getMailTransport();
    } catch (error) {
      if (
        error instanceof MailTransportUnavailableError ||
        error instanceof MailTransportConfigurationError
      ) {
        console.error("Email verification transport is unavailable");
        return formError(request, 503, "email_unavailable", "/profile");
      }
      throw error;
    }
  }

  try {
    const result = await updateUserProfile(guard.session.userId, {
      name,
      email,
    });

    if (result.emailChanged && result.verificationToken && transport) {
      try {
        await sendMail(
          verificationMessage(email, requestBaseUrl(request), result.verificationToken),
          transport,
        );
      } catch (error) {
        if (!(error instanceof MailDeliveryError)) {
          throw error;
        }
        console.error("Verification email delivery failed");
        return formError(request, 503, "email_delivery_failed", "/profile");
      }
    }

    return formResponse(
      request,
      200,
      result.emailChanged ? "profile_updated_verify_email" : "profile_updated",
      result.emailChanged ? "/verify-email" : "/profile",
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return formError(request, 409, "email_unavailable", "/profile");
    }
    throw error;
  }
}
