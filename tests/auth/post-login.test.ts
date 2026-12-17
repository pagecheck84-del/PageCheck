import { UserRole } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { getPostLoginDestination } from "../../src/lib/auth/post-login";

describe("post-login destination", () => {
  it.each([UserRole.buyer, UserRole.seller, UserRole.admin])(
    "sends %s users to the home page",
    (role) => {
      expect(getPostLoginDestination(role, false)).toBe("/");
    },
  );

  it.each([UserRole.buyer, UserRole.seller, UserRole.admin])(
    "sends restricted %s users to support",
    (role) => {
      expect(getPostLoginDestination(role, true)).toBe("/support");
    },
  );
});
