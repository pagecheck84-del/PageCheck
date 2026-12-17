import { NextRequest, NextResponse } from "next/server";
import {
  isPublicAuthPath,
  isPublicPagePath,
  isGuestOnlyPagePath,
  isRestrictedSessionAllowed,
  isStateChangingMethod,
} from "@/lib/auth/access";
import { isSameOriginRequest } from "@/lib/auth/csrf";
import { getRequestSession } from "@/lib/auth/session";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    isStateChangingMethod(request.method) &&
    !isSameOriginRequest(request)
  ) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const session = await getRequestSession(request);

  if (session?.isRestricted) {
    if (
      request.method === "GET" &&
      isGuestOnlyPagePath(pathname)
    ) {
      return NextResponse.redirect(new URL("/support", request.url));
    }

    if (isRestrictedSessionAllowed(request.method, pathname)) {
      return NextResponse.next();
    }

    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (isPublicPagePath(pathname) || isPublicAuthPath(pathname)) {
    return NextResponse.next();
  }

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)"],
};
