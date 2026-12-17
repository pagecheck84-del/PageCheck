import { UserRole } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { getAccountMenuLinks } from "../../src/lib/ui/account-menu";

describe("role-based account navigation", () => {
  it.each([
    [UserRole.buyer, ["/profile", "/my-reviews", "/support"]],
    [UserRole.seller, ["/profile", "/seller/dashboard", "/support"]],
    [UserRole.admin, ["/profile", "/admin", "/admin/support"]],
  ] as const)("shows common and role-specific links for %s", (role, hrefs) => {
    expect(
      getAccountMenuLinks(role, false).map((link) => link.href),
    ).toEqual(hrefs);
  });

  it.each([UserRole.buyer, UserRole.seller, UserRole.admin])(
    "keeps restricted %s accounts on support only",
    (role) => {
      expect(getAccountMenuLinks(role, true)).toEqual([
        { href: "/support", label: "پشتیبانی" },
      ]);
    },
  );
});
