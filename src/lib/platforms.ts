import { Platform } from "@prisma/client";

export const SUPPORTED_PLATFORMS = [
  Platform.instagram,
  Platform.telegram,
] as const;

export type SupportedPlatform = (typeof SUPPORTED_PLATFORMS)[number];

export function isSupportedPlatform(value: unknown): value is SupportedPlatform {
  return (
    value === Platform.instagram ||
    value === Platform.telegram
  );
}
