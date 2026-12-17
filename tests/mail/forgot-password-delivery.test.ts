import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  consumeRateLimit: vi.fn(),
  findUser: vi.fn(),
  getMailTransport: vi.fn(),
  issueToken: vi.fn(),
  revokeToken: vi.fn(),
  sendMail: vi.fn(),
}));

vi.mock("@/lib/auth/guards", () => ({
  requireSameOrigin: () => null,
}));

vi.mock("@/lib/auth/rate-limit", () => ({
  consumeRateLimit: mocks.consumeRateLimit,
}));

vi.mock("@/lib/auth/password-reset", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/auth/password-reset")>();
  return {
    ...actual,
    issuePasswordResetToken: mocks.issueToken,
    revokePasswordResetToken: mocks.revokeToken,
  };
});

vi.mock("@/lib/mail/transport", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/mail/transport")>();
  return {
    ...actual,
    getMailTransport: mocks.getMailTransport,
    sendMail: mocks.sendMail,
  };
});

vi.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: mocks.findUser },
  },
}));

import { POST } from "@/app/api/auth/forgot-password/route";
import {
  MailDeliveryError,
  MailTransportUnavailableError,
} from "@/lib/mail/transport";

function request(email: string) {
  return new Request("https://pagecheck.test/api/auth/forgot-password", {
    method: "POST",
    headers: {
      accept: "application/json",
      origin: "https://pagecheck.test",
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ email }),
  });
}

describe("forgot-password email failures", () => {
  beforeEach(() => {
    vi.stubEnv("APP_ORIGIN", "https://pagecheck.test");
    mocks.consumeRateLimit.mockResolvedValue({ allowed: true });
    mocks.findUser.mockResolvedValue({ email: "buyer@example.test" });
    mocks.issueToken.mockResolvedValue("one-time-reset-token");
    mocks.revokeToken.mockResolvedValue(undefined);
    mocks.getMailTransport.mockReturnValue({});
    mocks.sendMail.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("uses the same generic response when no production transport is configured", async () => {
    mocks.getMailTransport.mockImplementation(() => {
      throw new MailTransportUnavailableError();
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await POST(request("buyer@example.test"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      message: "If the address is registered, a reset link will be sent.",
    });
    expect(mocks.findUser).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalledWith(
      expect.stringContaining("buyer@example.test"),
    );
  });

  it("revokes an undelivered token and returns the same generic response", async () => {
    mocks.sendMail.mockRejectedValue(
      new MailDeliveryError(),
    );
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await POST(request("buyer@example.test"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      message: "If the address is registered, a reset link will be sent.",
    });
    expect(mocks.revokeToken).toHaveBeenCalledWith(
      "buyer@example.test",
      "one-time-reset-token",
    );
    expect(log.mock.calls.flat().join(" ")).not.toContain(
      "one-time-reset-token",
    );
    expect(log.mock.calls.flat().join(" ")).not.toContain(
      "buyer@example.test",
    );
  });
});
