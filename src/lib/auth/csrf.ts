export function getApplicationOrigin(requestUrl: string): string | null {
  const configuredOrigin =
    process.env.APP_ORIGIN ??
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null);

  if (configuredOrigin) {
    try {
      return new URL(configuredOrigin).origin;
    } catch {
      return null;
    }
  }

  if (process.env.NODE_ENV === "production") {
    return null;
  }

  return new URL(requestUrl).origin;
}

export function isSameOriginRequest(request: Request): boolean {
  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    return false;
  }

  try {
    return (
      new URL(originHeader).origin === getApplicationOrigin(request.url)
    );
  } catch {
    return false;
  }
}
