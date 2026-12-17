import type { UserRole } from "@prisma/client";

export type AccountMenuLink = {
  href: string;
  label: string;
};

const profileLink: AccountMenuLink = {
  href: "/profile",
  label: "نمایه‌ی من",
};

const roleLinks: Record<UserRole, AccountMenuLink> = {
  buyer: { href: "/my-reviews", label: "تجربه‌های من" },
  seller: { href: "/seller/dashboard", label: "داشبورد فروشنده" },
  admin: { href: "/admin", label: "پنل مدیریت" },
};

export function getAccountMenuLinks(
  role: UserRole,
  isRestricted: boolean,
): AccountMenuLink[] {
  if (isRestricted) {
    return [{ href: "/support", label: "پشتیبانی" }];
  }

  const roleLink = roleLinks[role];
  const supportLink =
    role === "admin"
      ? { href: "/admin/support", label: "پشتیبانی" }
      : { href: "/support", label: "پشتیبانی" };
  return [profileLink, roleLink, supportLink];
}
