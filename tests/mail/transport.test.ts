import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const smtp = vi.hoisted(() => ({
  createTransport: vi.fn(),
  sendMail: vi.fn(),
}));

vi.mock("nodemailer", () => ({
  default: { createTransport: smtp.createTransport },
}));

import {
  DevelopmentMailTransport,
  GmailSmtpTransport,
  MailDeliveryError,
  MailTransportConfigurationError,
  MailTransportUnavailableError,
  getMailTransport,
} from "@/lib/mail/transport";

describe("mail transport", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("SMTP_USER", "");
    vi.stubEnv("SMTP_APP_PASSWORD", "");
    smtp.sendMail.mockResolvedValue({});
    smtp.createTransport.mockReturnValue({ sendMail: smtp.sendMail });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("uses the development transport only outside production when SMTP is absent", () => {
    expect(getMailTransport()).toBeInstanceOf(DevelopmentMailTransport);

    vi.stubEnv("NODE_ENV", "production");
    expect(() => getMailTransport()).toThrow(MailTransportUnavailableError);
  });

  it("rejects partial SMTP configuration without exposing credentials", () => {
    vi.stubEnv("SMTP_USER", "mailbox@example.test");
    expect(() => getMailTransport()).toThrow(MailTransportConfigurationError);
  });

  it("sends through Gmail SMTP and converts provider failures to a safe error", async () => {
    vi.stubEnv("SMTP_USER", "mailbox@example.test");
    vi.stubEnv("SMTP_APP_PASSWORD", "test-only-app-password");
    const transport = getMailTransport();

    expect(transport).toBeInstanceOf(GmailSmtpTransport);
    await transport.send({
      to: "buyer@example.test",
      subject: "Verify account",
      text: "A private reset token",
    });
    expect(smtp.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: "smtp.gmail.com",
        port: 465,
        secure: true,
        auth: {
          user: "mailbox@example.test",
          pass: "test-only-app-password",
        },
      }),
    );
    expect(smtp.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ to: "buyer@example.test" }),
    );

    smtp.sendMail.mockRejectedValueOnce(
      new Error("provider details and credentials must not escape"),
    );
    const failure = await transport
      .send({
        to: "buyer@example.test",
        subject: "Verify account",
        text: "A private reset token",
      })
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(MailDeliveryError);
    expect((failure as Error).message).not.toContain("credentials");
  });
});
