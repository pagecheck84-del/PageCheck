import type { MailMessage } from "@/lib/mail/transport";

export function verificationMessage(
  email: string,
  origin: string,
  token: string,
): MailMessage {
  const link = new URL("/verify-email", origin);
  link.searchParams.set("token", token);

  return {
    to: email,
    subject: "Verify your PageCheck email",
    text: `Verify your email address: ${link.toString()}`,
  };
}

export function passwordResetMessage(
  email: string,
  origin: string,
  token: string,
): MailMessage {
  const link = new URL("/reset-password", origin);
  link.searchParams.set("email", email);
  link.searchParams.set("token", token);

  return {
    to: email,
    subject: "Reset your PageCheck password",
    text: `Reset your password: ${link.toString()}`,
  };
}
