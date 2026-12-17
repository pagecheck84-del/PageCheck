import {
  addSessionCookie,
  formError,
  formResponse,
  readFormFields,
  requestIp,
} from "@/lib/auth/http";
import { requireSameOrigin } from "@/lib/auth/guards";
import { consumeRateLimit } from "@/lib/auth/rate-limit";
import {
  registerUser,
  RegistrationError,
} from "@/lib/auth/registration";
import { validateDisplayName, validateEmail, validatePasswordPair } from "@/lib/auth/validation";
import { verificationMessage } from "@/lib/mail/messages";
import {
  getMailTransport,
  MailDeliveryError,
  MailTransportConfigurationError,
  MailTransportUnavailableError,
  type MailTransport,
  sendMail,
} from "@/lib/mail/transport";
import { createSession } from "@/lib/auth/session";
import { requestBaseUrl } from "@/lib/auth/http";
import { isSupportedPlatform } from "@/lib/platforms";

const REGISTRATION_LIMIT = 5;
const REGISTRATION_WINDOW_MS = 15 * 60 * 1000;

export async function handleRegistration(
  request: Request,
  role: "buyer" | "seller",
): Promise<Response> {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const rateLimit = await consumeRateLimit(
    "registration",
    requestIp(request),
    REGISTRATION_LIMIT,
    REGISTRATION_WINDOW_MS,
  );
  if (!rateLimit.allowed) {
    return formError(
      request,
      429,
      "too_many_requests",
      role === "seller" ? "/register/seller" : "/register",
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
      console.error("Registration email transport is unavailable");
      return formError(
        request,
        503,
        "email_unavailable",
        role === "seller" ? "/register/seller" : "/register",
      );
    }
    throw error;
  }

  const fields = await readFormFields(request);
  const email = fields.email ?? "";
  const password = fields.password ?? "";
  const confirmation = fields.password_confirmation ?? "";
  const name = fields.name ?? "";

  if (
    !validateDisplayName(name) ||
    !validateEmail(email) ||
    !validatePasswordPair(password, confirmation)
  ) {
    return formError(
      request,
      400,
      "invalid_registration_details",
      role === "seller" ? "/register/seller" : "/register",
    );
  }

  let platform: "instagram" | "telegram" | undefined;
  if (role === "seller") {
    platform = isSupportedPlatform(fields.platform) ? fields.platform : undefined;
    if (!platform || !fields.handle) {
      return formError(request, 400, "invalid_seller_details", "/register/seller");
    }
  }

  try {
    const registration = await registerUser({
      name,
      email,
      password,
      role,
      ...(platform ? { platform, handle: fields.handle } : {}),
    });

    const session = await createSession(
      registration.user.id,
      false,
      request,
    );
    try {
      await sendMail(
        verificationMessage(
          registration.user.email,
          requestBaseUrl(request),
          registration.verificationToken,
        ),
        mailTransport,
      );
    } catch (error) {
      if (!(error instanceof MailDeliveryError)) {
        throw error;
      }
      console.error("Registration email delivery failed");
      return addSessionCookie(
        formError(
          request,
          503,
          "email_delivery_failed",
          "/verify-email",
        ),
        session.token,
        session.expiresAt,
      );
    }

    const response = formResponse(
      request,
      201,
      "verification_required",
      "/verify-email",
    );
    return addSessionCookie(response, session.token, session.expiresAt);
  } catch (error) {
    if (error instanceof RegistrationError) {
      return formError(
        request,
        error.status,
        error.message,
        role === "seller" ? "/register/seller" : "/register",
      );
    }

    throw error;
  }
}
