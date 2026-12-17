import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { getRequestSession } = vi.hoisted(() => ({
  getRequestSession: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ getRequestSession }));

import { proxy } from "../../src/proxy";

const restrictedSession = {
  id: "session-id",
  userId: 12,
  isRestricted: true,
  createdAt: new Date(),
  lastActivityAt: new Date(),
  expiresAt: new Date(Date.now() + 60_000),
  user: {
    id: 12,
    name: "Blocked user",
    email: "blocked@example.test",
    role: "buyer",
    bannedAt: new Date(),
  },
};

describe("server-wide restricted-session enforcement", () => {
  beforeEach(() => {
    getRequestSession.mockReset();
  });

  it("allows only read-only support GETs and logout for restricted sessions", async () => {
    getRequestSession.mockResolvedValue(restrictedSession);

    const supportResponse = await proxy(
      new NextRequest("https://pagecheck.example/support/42"),
    );
    const logoutResponse = await proxy(
      new NextRequest("https://pagecheck.example/api/auth/logout", {
        method: "POST",
        headers: { origin: "https://pagecheck.example" },
      }),
    );
    const writeResponse = await proxy(
      new NextRequest("https://pagecheck.example/support/42/messages", {
        method: "POST",
        headers: { origin: "https://pagecheck.example" },
      }),
    );
    const readMarkerResponse = await proxy(
      new NextRequest("https://pagecheck.example/api/support/42/read", {
        method: "POST",
        headers: { origin: "https://pagecheck.example" },
      }),
    );

    expect(supportResponse.status).toBe(200);
    expect(logoutResponse.status).toBe(200);
    expect(writeResponse.status).toBe(403);
    expect(readMarkerResponse.status).toBe(403);
  });

  it("denies profile, admin, review, and unknown routes by default", async () => {
    getRequestSession.mockResolvedValue(restrictedSession);

    for (const pathname of [
      "/profile",
      "/admin/users",
      "/my-reviews",
      "/pages/instagram/example",
      "/",
      "/unknown-action",
    ]) {
      const response = await proxy(
        new NextRequest(`https://pagecheck.example${pathname}`),
      );
      expect(response.status).toBe(403);
    }
  });

  it("rejects cross-origin state-changing requests before session policy", async () => {
    getRequestSession.mockResolvedValue(restrictedSession);

    const response = await proxy(
      new NextRequest("https://pagecheck.example/api/auth/logout", {
        method: "POST",
        headers: { origin: "https://attacker.example" },
      }),
    );

    expect(response.status).toBe(403);
    expect(getRequestSession).not.toHaveBeenCalled();
  });

  it("requires a session for protected pages and APIs", async () => {
    getRequestSession.mockResolvedValue(null);

    const publicPageResponse = await proxy(
      new NextRequest("https://pagecheck.example/pages/instagram/example"),
    );
    const pageResponse = await proxy(
      new NextRequest("https://pagecheck.example/profile"),
    );
    const reviewFormResponse = await proxy(
      new NextRequest(
        "https://pagecheck.example/pages/42/reviews/create?source=profile",
      ),
    );
    const apiResponse = await proxy(
      new NextRequest("https://pagecheck.example/api/sessions"),
    );

    expect(publicPageResponse.status).toBe(200);
    expect(pageResponse.headers.get("location")).toBe(
      "https://pagecheck.example/login",
    );
    const loginUrl = new URL(reviewFormResponse.headers.get("location")!);
    expect(loginUrl.pathname).toBe("/login");
    expect(loginUrl.searchParams.get("redirectTo")).toBe(
      "/pages/42/reviews/create",
    );
    expect(apiResponse.status).toBe(401);
  });
});
