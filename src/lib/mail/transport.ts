import nodemailer, { type Transporter } from "nodemailer";

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
};

export interface MailTransport {
  send(message: MailMessage): Promise<void>;
}

export class MailTransportUnavailableError extends Error {
  constructor() {
    super("No production mail transport is configured");
    this.name = "MailTransportUnavailableError";
  }
}

export class MailTransportConfigurationError extends Error {
  constructor() {
    super("SMTP_USER and SMTP_APP_PASSWORD must be configured together");
    this.name = "MailTransportConfigurationError";
  }
}

export class MailDeliveryError extends Error {
  constructor() {
    super("Email delivery failed");
    this.name = "MailDeliveryError";
  }
}

export class DevelopmentMailTransport implements MailTransport {
  async send(message: MailMessage): Promise<void> {
    if (process.env.NODE_ENV === "production") {
      throw new MailTransportUnavailableError();
    }

    console.info("Development email suppressed", {
      subject: message.subject,
    });
  }
}

export class GmailSmtpTransport implements MailTransport {
  private readonly transporter: Transporter;

  constructor(
    private readonly user: string,
    appPassword: string,
    transporter?: Transporter,
  ) {
    this.transporter =
      transporter ??
      nodemailer.createTransport({
        host: "smtp.gmail.com",
        port: 465,
        secure: true,
        auth: { user, pass: appPassword },
      });
  }

  async send(message: MailMessage): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: this.user,
        to: message.to,
        subject: message.subject,
        text: message.text,
      });
    } catch {
      throw new MailDeliveryError();
    }
  }
}

export function getMailTransport(transport?: MailTransport): MailTransport {
  if (transport) {
    if (
      process.env.NODE_ENV === "production" &&
      transport instanceof DevelopmentMailTransport
    ) {
      throw new MailTransportUnavailableError();
    }

    return transport;
  }

  const smtpUser = process.env.SMTP_USER?.trim() ?? "";
  const smtpPassword = process.env.SMTP_APP_PASSWORD ?? "";
  if (smtpUser && smtpPassword) {
    return new GmailSmtpTransport(smtpUser, smtpPassword);
  }
  if (smtpUser || smtpPassword) {
    throw new MailTransportConfigurationError();
  }

  if (process.env.NODE_ENV === "production") {
    throw new MailTransportUnavailableError();
  }

  return new DevelopmentMailTransport();
}

export async function sendMail(
  message: MailMessage,
  transport?: MailTransport,
): Promise<void> {
  const selectedTransport = getMailTransport(transport);
  await selectedTransport.send(message);
}
