import { hash as bcryptHash } from "bcryptjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  equalSha256Hashes,
  hashOpaqueToken,
  verifyPassword,
} from "../../src/lib/auth/crypto";
import { getRequestSession } from "../../src/lib/auth/session";
import {
  isBuyerReviewReturnPath,
  isPublicAuthPath,
  isRestrictedSessionAllowed,
  isStateChangingMethod,
} from "../../src/lib/auth/access";
import { isSameOriginRequest } from "../../src/lib/auth/csrf";
import {
  DevelopmentMailTransport,
  MailTransportUnavailableError,
  getMailTransport,
} from "../../src/lib/mail/transport";

describe("legacy password compatibility", () => {
  it("verifies Laravel $2y$ BCrypt hashes without rewriting them", async () => {
    const bcryptHashValue = await bcryptHash("correct horse battery", 4);
    const laravelHash = bcryptHashValue.replace("$2b$", "$2y$");

    expect(await verifyPassword("correct horse battery", laravelHash)).toBe(true);
    expect(await verifyPassword("wrong password", laravelHash)).toBe(false);
    expect(laravelHash.startsWith("$2y$")).toBe(true);
  });

  it("rejects malformed or non-BCrypt stored hashes", async () => {
    await expect(verifyPassword("password", "not-a-hash")).resolves.toBe(false);
  });
});

describe("opaque token hashing", () => {
  it("stores a SHA-256 digest rather than the original token", () => {
    const token = "test-one-time-token";
    const digest = hashOpaqueToken(token);

    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(digest).not.toContain(token);
    expect(equalSha256Hashes(digest, digest)).toBe(true);
    expect(equalSha256Hashes(digest, "invalid")).toBe(false);
  });
});

describe("session cookie parsing", () => {
  it("ignores malformed cookie values without querying the database", async () => {
    await expect(
      getRequestSession(
        new Request("https://pagecheck.example/profile", {
          headers: { cookie: "pagecheck_session=%ZZ" },
        }),
      ),
    ).resolves.toBeNull();
  });
});

describe("restricted-session route policy", () => {
  it("allows only read-only support routes and logout", () => {
    expect(isRestrictedSessionAllowed("GET", "/support")).toBe(true);
    expect(isRestrictedSessionAllowed("GET", "/support/12")).toBe(true);
    expect(isRestrictedSessionAllowed("POST", "/api/auth/logout")).toBe(true);
    expect(isRestrictedSessionAllowed("GET", "/support/create")).toBe(false);
    expect(isRestrictedSessionAllowed("POST", "/support/12/messages")).toBe(false);
    expect(isRestrictedSessionAllowed("GET", "/profile")).toBe(false);
    expect(isRestrictedSessionAllowed("GET", "/support/12/other")).toBe(false);
    expect(isRestrictedSessionAllowed("GET", "/api/auth/logout")).toBe(false);
  });

  it("recognizes only explicit public auth handlers", () => {
    expect(isPublicAuthPath("/api/auth/login")).toBe(true);
    expect(isPublicAuthPath("/api/auth/forgot-password")).toBe(true);
    expect(isPublicAuthPath("/api/auth/profile")).toBe(false);
  });

  it("identifies state-changing methods", () => {
    expect(isStateChangingMethod("GET")).toBe(false);
    expect(isStateChangingMethod("HEAD")).toBe(false);
    expect(isStateChangingMethod("POST")).toBe(true);
    expect(isStateChangingMethod("DELETE")).toBe(true);
  });

  it("allows only buyer review destinations as post-login return paths", () => {
    expect(isBuyerReviewReturnPath("/pages/42/reviews/create")).toBe(true);
    expect(isBuyerReviewReturnPath("/my-reviews")).toBe(true);
    expect(isBuyerReviewReturnPath("/my-reviews/42/edit")).toBe(true);
    expect(isBuyerReviewReturnPath("//attacker.example")).toBe(false);
    expect(isBuyerReviewReturnPath("/admin/users")).toBe(false);
  });
});

describe("same-origin CSRF validation", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("requires a matching Origin and rejects missing or cross-origin requests", () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("APP_ORIGIN", undefined);
    vi.stubEnv("NEXT_PUBLIC_APP_URL", undefined);
    vi.stubEnv("VERCEL_URL", undefined);

    expect(
      isSameOriginRequest(
        new Request("https://pagecheck.example/api/auth/login", {
          method: "POST",
          headers: { origin: "https://pagecheck.example" },
        }),
      ),
    ).toBe(true);
    expect(
      isSameOriginRequest(
        new Request("https://pagecheck.example/api/auth/login", {
          method: "POST",
          headers: { origin: "https://attacker.example" },
        }),
      ),
    ).toBe(false);
    expect(
      isSameOriginRequest(
        new Request("https://pagecheck.example/api/auth/login", {
          method: "POST",
        }),
      ),
    ).toBe(false);
  });

  it("fails closed in production when no trusted origin is configured", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_ORIGIN", undefined);
    vi.stubEnv("NEXT_PUBLIC_APP_URL", undefined);
    vi.stubEnv("VERCEL_URL", undefined);

    expect(
      isSameOriginRequest(
        new Request("https://pagecheck.example/api/auth/login", {
          method: "POST",
          headers: { origin: "https://pagecheck.example" },
        }),
      ),
    ).toBe(false);
  });
});

describe("development mail transport", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("is unavailable in production before any message can be logged", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);

    expect(() => getMailTransport()).toThrow(MailTransportUnavailableError);
    await expect(
      new DevelopmentMailTransport().send({
        to: "user@example.test",
        subject: "Reset",
        text: "token=do-not-log",
      }),
    ).rejects.toThrow(MailTransportUnavailableError);
    expect(info).not.toHaveBeenCalled();
  });
});
