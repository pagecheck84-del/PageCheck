const authPublicPaths = new Set([
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/register/seller",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/auth/logout",
]);

export function isPublicAuthPath(pathname: string): boolean {
  return authPublicPaths.has(pathname);
}

export function isPublicPagePath(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/register/seller" ||
    pathname === "/forgot-password" ||
    pathname === "/reset-password" ||
    pathname.startsWith("/reset-password/") ||
    /^\/pages\/[^/]+\/[^/]+$/.test(pathname)
  );
}

export function isRestrictedSessionAllowed(
  method: string,
  pathname: string,
): boolean {
  if (method === "POST" && pathname === "/api/auth/logout") {
    return true;
  }

  if (method !== "GET") {
    return false;
  }

  return pathname === "/support" || /^\/support\/[1-9]\d*$/.test(pathname);
}

export function isBuyerReviewReturnPath(pathname: string): boolean {
  return (
    /^\/pages\/[1-9]\d*\/reviews\/create$/.test(pathname) ||
    /^\/my-reviews(?:\/[1-9]\d*\/edit)?$/.test(pathname)
  );
}

export function isStateChangingMethod(method: string): boolean {
  return !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());
}
