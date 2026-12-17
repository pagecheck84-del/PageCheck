import { Platform } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { normalizeSellerHandle } from "../../src/lib/auth/handles";
import { isSupportedPlatform } from "../../src/lib/platforms";

describe("seller handle normalization", () => {
  it("normalizes a profile URL and lowercases its lookup key", () => {
    expect(
      normalizeSellerHandle(
        "https://instagram.com/@Shop?utm_source=signup",
        Platform.instagram,
      ),
    ).toEqual({
      ok: true,
      platform: Platform.instagram,
      handle: "Shop",
      handleKey: "shop",
    });
  });

  it("accepts supported Telegram short links", () => {
    expect(
      normalizeSellerHandle("t.me/s/Shop_123", Platform.telegram),
    ).toEqual({
      ok: true,
      platform: Platform.telegram,
      handle: "Shop_123",
      handleKey: "shop_123",
    });
  });

  it("rejects links for a different platform and non-profile paths", () => {
    expect(
      normalizeSellerHandle("https://t.me/Shop_123", Platform.instagram),
    ).toMatchObject({ ok: false, error: "handle_platform_mismatch" });
    expect(
      normalizeSellerHandle("instagram.com/p/post", Platform.instagram),
    ).toMatchObject({
      ok: false,
      error: "instagram_content_link_not_supported",
    });
  });

  it("validates plain handles against each platform's rules", () => {
    expect(
      normalizeSellerHandle("@shor", Platform.telegram),
    ).toMatchObject({ ok: false });
    expect(normalizeSellerHandle("shop", Platform.instagram)).toMatchObject({
      ok: true,
      handle: "shop",
    });
  });

  it("rejects unsupported platforms without changing the legacy enum", () => {
    expect(isSupportedPlatform(Platform.instagram)).toBe(true);
    expect(isSupportedPlatform(Platform.telegram)).toBe(true);
    expect(isSupportedPlatform(Platform.basalam)).toBe(false);
    expect(
      normalizeSellerHandle(
        "https://basalam.com/shop",
        Platform.instagram,
      ),
    ).toMatchObject({ ok: false, error: "handle_invalid_url" });
  });
});
