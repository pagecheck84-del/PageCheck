import { describe, expect, it } from "vitest";
import {
  HandleInputError,
  normalizeHandle,
} from "@/lib/pages/handle-normalizer";

describe("normalizeHandle", () => {
  it("normalizes plain and @-prefixed handles without changing display casing", () => {
    expect(normalizeHandle("  @GoldGallery  ")).toEqual({
      platform: null,
      handle: "GoldGallery",
      handleKey: "goldgallery",
    });
  });

  it.each([
    ["https://Instagram.com/GoldGallery/?utm=1", "instagram", "GoldGallery"],
    ["M.Instagram.com/Case_Shop/", "instagram", "Case_Shop"],
    ["instagr.am/Case.Shop?x=1", "instagram", "Case.Shop"],
    ["https://t.me/RAMUSMEME", "telegram", "RAMUSMEME"],
    ["www.telegram.me/Book_Cafe/?start=1", "telegram", "Book_Cafe"],
    ["telegram.dog/BookCafe", "telegram", "BookCafe"],
    ["t.me/s/BookCafe/", "telegram", "BookCafe"],
  ] as const)("parses supported profile links: %s", (input, platform, handle) => {
    expect(normalizeHandle(input)).toEqual({
      platform,
      handle,
      handleKey: handle.toLowerCase(),
    });
  });

  it("accepts a handle that is valid for either supported platform", () => {
    expect(normalizeHandle("@shop")).toMatchObject({
      handle: "shop",
      platform: null,
    });
    expect(normalizeHandle("shopname")).toMatchObject({
      handle: "shopname",
      platform: null,
    });
  });

  it.each([
    ["https://example.com/store", "invalid_url"],
    ["ftp://instagram.com/shop", "invalid_url"],
    ["https://user:pass@instagram.com/shop", "invalid_url"],
    ["https://instagram.com", "missing_username"],
    ["https://instagram.com/p/ABC123", "instagram_content_link"],
    ["instagram.com/reel/ABC123/", "instagram_content_link"],
    ["instagram.com/stories/Shop/123", "instagram_content_link"],
    ["t.me/+PrivateInvite", "telegram_invite"],
    ["https://t.me/joinchat/PrivateInvite", "telegram_invite"],
    ["t.me/s/BookCafe/extra", "profile_link_only"],
    ["https://t.me/BookCafe/post", "profile_link_only"],
    ["https://basalam.com/shop", "invalid_url"],
    ["bad-name", "invalid_handle"],
  ] as const)("rejects unsupported input %s", (input, code) => {
    expect(() => normalizeHandle(input)).toThrowError(
      expect.objectContaining({ code }),
    );
  });

  it("enforces platform-specific handle grammar and mismatch rules", () => {
    expect(() => normalizeHandle("invalid-handle", "instagram")).toThrow(
      new HandleInputError("invalid_instagram_handle"),
    );
    expect(() => normalizeHandle("four", "telegram")).toThrow(
      new HandleInputError("invalid_telegram_handle"),
    );
    expect(() =>
      normalizeHandle("https://t.me/BookCafe", "instagram"),
    ).toThrow(new HandleInputError("platform_mismatch"));
  });

  it("returns null for blank values", () => {
    expect(normalizeHandle("  ")).toBeNull();
  });
});
