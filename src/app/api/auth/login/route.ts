import { NextResponse } from "next/server";
import { clearRateLimit, consumeRateLimit } from "@/lib/auth/rate-limit";
import {
  addSessionCookie,
  formError,
  readFormFields,
  requestIp,
} from "@/lib/auth/http";
import { requireSameOrigin } from "@/lib/auth/guards";
import { isBuyerReviewReturnPath } from "@/lib/auth/access";
import { normalizeEmail } from "@/lib/auth/validation";
import { verifyPassword } from "@/lib/auth/crypto";
import { createSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

const LOGIN_ACCOUNT_LIMIT = 5;
const LOGIN_IP_LIMIT = 20;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const fields = await readFormFields(request);
  const email = normalizeEmail(fields.email ?? "");
  const password = fields.password ?? "";
  const [accountLimit, ipLimit] = await Promise.all([
    consumeRateLimit(
      "login-account",
      email,
      LOGIN_ACCOUNT_LIMIT,
      LOGIN_WINDOW_MS,
    ),
    consumeRateLimit(
      "login-ip",
      requestIp(request),
      LOGIN_IP_LIMIT,
      LOGIN_WINDOW_MS,
    ),
  ]);

  if (!accountLimit.allowed || !ipLimit.allowed) {
    return formError(request, 429, "too_many_requests", "/login");
  }

  const user = email ? await prisma.user.findUnique({ where: { email } }) : null;
  const validPassword =
    password.length > 0 &&
    user !== null &&
    (await verifyPassword(password, user.password));

  if (!user || !validPassword) {
    return formError(request, 401, "invalid_credentials", "/login");
  }

  await clearRateLimit("login-account", email);
  const restricted = user.bannedAt !== null;
  const session = await createSession(user.id, restricted, request);
  const requestedReturnPath = fields.redirectTo ?? "";
  const destination = restricted
    ? "/support"
    : user.role === "admin"
      ? "/admin/users"
      : user.role === "buyer" &&
          isBuyerReviewReturnPath(requestedReturnPath)
        ? requestedReturnPath
        : "/profile";

  const response =
    (request.headers.get("accept") ?? "").includes("application/json")
      ? NextResponse.json({ redirectTo: destination })
      : NextResponse.redirect(new URL(destination, request.url), 303);

  return addSessionCookie(response, session.token, session.expiresAt);
}
