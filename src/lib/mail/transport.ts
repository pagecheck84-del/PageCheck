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

export class DevelopmentMailTransport implements MailTransport {
  async send(message: MailMessage): Promise<void> {
    if (process.env.NODE_ENV === "production") {
      throw new MailTransportUnavailableError();
    }

    console.info("Development email", message);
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
