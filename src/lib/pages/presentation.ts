import type { SupportedPlatform } from "@/lib/platforms";

export function platformLabel(platform: SupportedPlatform): string {
  return platform === "instagram" ? "اینستاگرام" : "تلگرام";
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat("fa-IR").format(value);
}

export function formatRating(value: number | null): string {
  return value === null
    ? "هنوز امتیازی ثبت نشده"
    : new Intl.NumberFormat("fa-IR", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(value);
}
