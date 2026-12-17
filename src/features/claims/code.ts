import { randomBytes } from "node:crypto";
import type { SupportedPlatform } from "@/lib/platforms";

export const CLAIM_VERIFICATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function createClaimVerification(now = new Date()) {
  return {
    code: randomBytes(12).toString("hex"),
    expiresAt: new Date(now.getTime() + CLAIM_VERIFICATION_TTL_MS),
  };
}

export function claimProfileUrl(
  platform: SupportedPlatform,
  handle: string,
): string {
  return platform === "instagram"
    ? `https://www.instagram.com/${encodeURIComponent(handle)}/`
    : `https://t.me/${encodeURIComponent(handle)}`;
}

export function adminInstagramUsername(): string {
  const username = process.env.PAGECHECK_ADMIN_INSTAGRAM_USERNAME
    ?.trim()
    .replace(/^@/, "");
  if (!username || !/^[A-Za-z0-9._]{1,30}$/.test(username)) {
    throw new Error("PAGECHECK_ADMIN_INSTAGRAM_USERNAME must be configured");
  }
  return username;
}
