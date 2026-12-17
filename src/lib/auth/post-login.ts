import { UserRole } from "@prisma/client";

export function getPostLoginDestination(
  role: UserRole,
  isRestricted: boolean,
): "/" | "/support" {
  if (isRestricted) {
    return "/support";
  }

  switch (role) {
    case UserRole.buyer:
    case UserRole.seller:
    case UserRole.admin:
      return "/";
  }

  return "/";
}
