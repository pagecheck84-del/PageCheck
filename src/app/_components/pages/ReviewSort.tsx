import Link from "next/link";
import type { ReviewSort as ReviewSortValue } from "@/lib/pages/profile-queries";

export function ReviewSort({
  current,
  newestHref,
  helpfulHref,
}: {
  current: ReviewSortValue;
  newestHref: string;
  helpfulHref: string;
}) {
  const items = [
    { value: "newest" as const, label: "تازه‌ترین", href: newestHref },
    { value: "helpful" as const, label: "مفیدترین", href: helpfulHref },
  ];

  return (
    <nav aria-label="مرتب‌سازی بررسی‌ها" className="flex gap-2">
      {items.map((item) => {
        const active = item.value === current;
        return (
          <Link
            key={item.value}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-xl border px-4 py-2 text-sm font-bold transition ${
              active
                ? "border-primary bg-primary-soft text-primary-strong"
                : "border-line bg-white text-muted hover:border-primary/40 hover:text-ink"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
