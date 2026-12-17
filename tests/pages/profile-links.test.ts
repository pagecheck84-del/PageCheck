import { describe, expect, it } from "vitest";
import {
  parseReviewPage,
  publicPageReviewsUrl,
  publicPageUrl,
} from "@/lib/pages/profile-links";

const page = {
  id: 8,
  platform: "instagram" as const,
  handle: "GoldGallery",
  claimedBy: null,
};

describe("public page profile links", () => {
  it("preserves the handle display casing and encodes the profile path", () => {
    expect(publicPageUrl(page)).toBe("/pages/instagram/GoldGallery");
  });

  it("keeps sort while paginating and resets page when sort changes", () => {
    expect(publicPageReviewsUrl(page, "helpful", 3)).toBe(
      "/pages/instagram/GoldGallery?sort=helpful&page=3",
    );
    expect(publicPageReviewsUrl(page, "newest", 1)).toBe(
      "/pages/instagram/GoldGallery",
    );
  });

  it.each([
    [undefined, 1],
    ["0", 1],
    ["-1", 1],
    ["1.5", 1],
    ["999999999999999999999", 1],
    ["2", 2],
  ])("normalizes page parameter %s", (value, expected) => {
    expect(parseReviewPage(value)).toBe(expected);
  });
});
