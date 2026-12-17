import { NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  SESSION_ABSOLUTE_TIMEOUT_MS,
} from "@/lib/auth/session";

export async function readFormFields(
  request: Request,
): Promise<Record<string, string>> {
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    let body: unknown;
    try {
      body = await request.json();
    } catch (error) {
      if (error instanceof SyntaxError) {
        return {};
      }
      throw error;
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return {};
    }

    return Object.fromEntries(
      Object.entries(body).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
  }

  const formData = await request.formData();
  return Object.fromEntries(
    Array.from(formData.entries()).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

export function authError(
  message: string,
  status: number,
  headers?: HeadersInit,
): Response {
  return NextResponse.json({ error: message }, { status, headers });
}

export function authSuccess(
  message: string,
  status = 200,
): Response {
  return NextResponse.json({ message }, { status });
}

export function redirectTo(request: Request, pathname: string): Response {
  return NextResponse.redirect(new URL(pathname, request.url), 303);
}

export function formResponse(
  request: Request,
  status: number,
  message: string,
  redirectPath: string,
): Response {
  if ((request.headers.get("accept") ?? "").includes("application/json")) {
    return NextResponse.json({ message }, { status });
  }

  const url = new URL(redirectPath, request.url);
  url.searchParams.set("status", message);
  return NextResponse.redirect(url, 303);
}

export function formError(
  request: Request,
  status: number,
  error: string,
  redirectPath: string,
): Response {
  if ((request.headers.get("accept") ?? "").includes("application/json")) {
    return NextResponse.json({ error }, { status });
  }

  const url = new URL(redirectPath, request.url);
  url.searchParams.set("error", error);
  return NextResponse.redirect(url, 303);
}

export function addSessionCookie(
  response: Response,
  token: string,
  expiresAt: Date,
): Response {
  const nextResponse = new NextResponse(response.body, response);
  nextResponse.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    maxAge: Math.floor(SESSION_ABSOLUTE_TIMEOUT_MS / 1000),
  });
  return nextResponse;
}

export function clearSessionCookie(response: Response): Response {
  const nextResponse = new NextResponse(response.body, response);
  nextResponse.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
    maxAge: 0,
  });
  return nextResponse;
}

export function requestIp(request: Request): string {
  const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  return forwardedIp || realIp || "unknown";
}

export function requestBaseUrl(request: Request): string {
  const appOrigin =
    process.env.PUBLIC_APP_URL ??
    process.env.APP_ORIGIN ??
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null);

  if (appOrigin) {
    return new URL(appOrigin).origin;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("APP_ORIGIN must be configured in production");
  }

  return new URL(request.url).origin;
}
