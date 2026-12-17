import { afterEach, describe, expect, it, vi } from "vitest";
import {
  adminInstagramUsername,
  claimProfileUrl,
  CLAIM_VERIFICATION_TTL_MS,
  createClaimVerification,
} from "@/features/claims/code";

describe("claim verification codes", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("creates a random 24-character code that expires after seven days", () => {
    const now = new Date("2026-12-17T10:00:00.000Z");
    const first = createClaimVerification(now);
    const second = createClaimVerification(now);

    expect(first.code).toMatch(/^[a-f0-9]{24}$/);
    expect(second.code).toMatch(/^[a-f0-9]{24}$/);
    expect(second.code).not.toBe(first.code);
    expect(first.expiresAt.getTime() - now.getTime()).toBe(
      CLAIM_VERIFICATION_TTL_MS,
    );
    expect(CLAIM_VERIFICATION_TTL_MS).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it("builds profile links only for the supported platforms", () => {
    expect(claimProfileUrl("instagram", "shop.name")).toBe(
      "https://www.instagram.com/shop.name/",
    );
    expect(claimProfileUrl("telegram", "shop_name")).toBe(
      "https://t.me/shop_name",
    );
  });

  it("requires a configured admin Instagram username", () => {
    vi.stubEnv("PAGECHECK_ADMIN_INSTAGRAM_USERNAME", "@mehrshad_228");
    expect(adminInstagramUsername()).toBe("mehrshad_228");
    vi.stubEnv("PAGECHECK_ADMIN_INSTAGRAM_USERNAME", "");
    expect(() => adminInstagramUsername()).toThrow(
      "PAGECHECK_ADMIN_INSTAGRAM_USERNAME must be configured",
    );
  });
});
