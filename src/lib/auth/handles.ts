import { Platform } from "@prisma/client";

type HandleNormalization =
  | { ok: true; platform: Platform; handle: string; handleKey: string }
  | { ok: false; error: string };

const platformHosts: Record<string, Platform> = {
  "instagram.com": Platform.instagram,
  "m.instagram.com": Platform.instagram,
  "instagr.am": Platform.instagram,
  "t.me": Platform.telegram,
  "telegram.me": Platform.telegram,
  "telegram.dog": Platform.telegram,
  "basalam.com": Platform.basalam,
};

function platformFromHost(hostname: string): Platform | null {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  return platformHosts[host] ?? null;
}

function isValidHandle(handle: string, platform: Platform): boolean {
  switch (platform) {
    case Platform.instagram:
      return /^[A-Za-z0-9._]{1,30}$/.test(handle);
    case Platform.telegram:
      return /^[A-Za-z0-9_]{5,32}$/.test(handle);
    case Platform.basalam:
      return /^[A-Za-z0-9._]{1,255}$/.test(handle);
  }
}

export function normalizeSellerHandle(
  input: string,
  selectedPlatform: Platform,
): HandleNormalization {
  const value = input.trim();
  if (!value) {
    return { ok: false, error: "handle_missing_username" };
  }

  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
  const looksLikeUrl =
    hasScheme || /^www\./i.test(value) || /[/?#]/.test(value);

  if (looksLikeUrl) {
    const scheme = hasScheme
      ? value.slice(0, value.indexOf(":")).toLowerCase()
      : "https";
    if (scheme !== "http" && scheme !== "https") {
      return { ok: false, error: "handle_invalid_url" };
    }

    let url: URL;
    try {
      url = new URL(hasScheme ? value : `https://${value}`);
    } catch {
      return { ok: false, error: "handle_invalid_url" };
    }

    const parsedPlatform = platformFromHost(url.hostname);
    if (
      !parsedPlatform ||
      url.username.length > 0 ||
      url.password.length > 0
    ) {
      return { ok: false, error: "handle_invalid_url" };
    }
    if (parsedPlatform !== selectedPlatform) {
      return { ok: false, error: "handle_platform_mismatch" };
    }

    const segments = url.pathname.split("/").filter(Boolean);
    if (segments.length === 0) {
      return { ok: false, error: "handle_missing_username" };
    }

    if (parsedPlatform === Platform.instagram) {
      if (
        ["p", "reel", "reels", "tv", "stories", "explore"].includes(
          segments[0].toLowerCase(),
        )
      ) {
        return { ok: false, error: "instagram_content_link_not_supported" };
      }
      if (segments.length !== 1) {
        return { ok: false, error: "handle_profile_link_only" };
      }
    }

    if (parsedPlatform === Platform.telegram) {
      if (segments[0].startsWith("+") || segments[0].toLowerCase() === "joinchat") {
        return { ok: false, error: "telegram_invite_not_supported" };
      }
      if (segments[0].toLowerCase() === "s" && segments.length === 2) {
        segments.splice(0, 1);
      } else if (segments.length !== 1) {
        return { ok: false, error: "handle_profile_link_only" };
      }
    }

    if (parsedPlatform === Platform.basalam && segments.length !== 1) {
      return { ok: false, error: "handle_profile_link_only" };
    }

    const handle = segments[0].replace(/^@/, "");
    if (!isValidHandle(handle, selectedPlatform)) {
      return { ok: false, error: "invalid_handle" };
    }

    return {
      ok: true,
      platform: selectedPlatform,
      handle,
      handleKey: handle.toLowerCase(),
    };
  }

  const handle = value.replace(/^@/, "");
  if (!isValidHandle(handle, selectedPlatform)) {
    return { ok: false, error: "invalid_handle" };
  }

  return {
    ok: true,
    platform: selectedPlatform,
    handle,
    handleKey: handle.toLowerCase(),
  };
}
