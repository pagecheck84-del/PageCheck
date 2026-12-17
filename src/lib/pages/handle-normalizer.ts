import {
  isSupportedPlatform,
  type SupportedPlatform,
} from "@/lib/platforms";

export type HandleInputErrorCode =
  | "invalid_url"
  | "missing_username"
  | "profile_link_only"
  | "instagram_content_link"
  | "telegram_invite"
  | "invalid_handle"
  | "invalid_instagram_handle"
  | "invalid_telegram_handle"
  | "platform_mismatch";

export class HandleInputError extends Error {
  constructor(readonly code: HandleInputErrorCode) {
    super(code);
    this.name = "HandleInputError";
  }
}

export type NormalizedHandle = {
  platform: SupportedPlatform | null;
  handle: string;
  handleKey: string;
};

type ParsedProfileLink = {
  platform: SupportedPlatform;
  handle: string;
};

function platformForHost(hostname: string): SupportedPlatform | null {
  const host = hostname.toLowerCase().replace(/^www\./, "");

  if (["instagram.com", "m.instagram.com", "instagr.am"].includes(host)) {
    return "instagram";
  }
  if (["t.me", "telegram.me", "telegram.dog"].includes(host)) {
    return "telegram";
  }

  return null;
}

function isValidHandle(handle: string, platform: SupportedPlatform): boolean {
  return platform === "instagram"
    ? /^[A-Za-z0-9._]{1,30}$/.test(handle)
    : /^[A-Za-z0-9_]{5,32}$/.test(handle);
}

function looksLikeUrl(value: string, hasScheme: boolean): boolean {
  if (hasScheme || /^www\./i.test(value) || /[/?#]/.test(value)) {
    return true;
  }

  try {
    return platformForHost(new URL(`https://${value}`).hostname) !== null;
  } catch {
    return false;
  }
}

function parseProfileLink(value: string): ParsedProfileLink | null {
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
  if (!looksLikeUrl(value, hasScheme)) {
    return null;
  }

  let url: URL;
  try {
    url = new URL(hasScheme ? value : `https://${value}`);
  } catch {
    throw new HandleInputError("invalid_url");
  }

  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username.length > 0 ||
    url.password.length > 0
  ) {
    throw new HandleInputError("invalid_url");
  }

  const platform = platformForHost(url.hostname);
  if (!platform) {
    throw new HandleInputError("invalid_url");
  }

  const path = url.pathname.replace(/^\/+|\/+$/g, "");
  const segments = path === "" ? [] : path.split("/");
  if (segments.length === 0) {
    throw new HandleInputError("missing_username");
  }

  let handle: string;
  if (platform === "instagram") {
    if (
      ["p", "reel", "reels", "tv", "stories", "explore"].includes(
        segments[0].toLowerCase(),
      )
    ) {
      throw new HandleInputError("instagram_content_link");
    }
    if (segments.length !== 1) {
      throw new HandleInputError("profile_link_only");
    }
    handle = segments[0];
  } else if (segments[0].startsWith("+") || segments[0].toLowerCase() === "joinchat") {
    throw new HandleInputError("telegram_invite");
  } else if (segments[0].toLowerCase() === "s" && segments.length === 2) {
    handle = segments[1];
  } else if (segments.length === 1) {
    handle = segments[0];
  } else {
    throw new HandleInputError("profile_link_only");
  }

  return { platform, handle: handle.replace(/^@+/, "") };
}

export function normalizeHandle(
  value: string,
  selectedPlatform?: SupportedPlatform,
): NormalizedHandle | null {
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }

  const link = parseProfileLink(trimmed);
  const handle = link?.handle ?? trimmed.replace(/^@+/, "");
  const platform = link?.platform ?? selectedPlatform ?? null;

  if (link && selectedPlatform && link.platform !== selectedPlatform) {
    throw new HandleInputError("platform_mismatch");
  }

  if (platform) {
    if (!isSupportedPlatform(platform) || !isValidHandle(handle, platform)) {
      throw new HandleInputError(
        platform === "instagram"
          ? "invalid_instagram_handle"
          : "invalid_telegram_handle",
      );
    }
  } else if (
    !isValidHandle(handle, "instagram") &&
    !isValidHandle(handle, "telegram")
  ) {
    throw new HandleInputError("invalid_handle");
  }

  return {
    platform,
    handle,
    handleKey: handle.toLowerCase(),
  };
}
