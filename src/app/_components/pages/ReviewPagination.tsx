import Link from "next/link";
import { formatCount } from "@/lib/pages/presentation";

export function ReviewPagination({
  currentPage,
  totalPages,
  previousHref,
  nextHref,
}: {
  currentPage: number;
  totalPages: number;
  previousHref: string | null;
  nextHref: string | null;
}) {
  if (totalPages <= 1) {
    return null;
  }

  return (
    <nav
      aria-label="صفحه‌بندی بررسی‌ها"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-line bg-white p-4"
    >
      {previousHref ? (
        <Link
          href={previousHref}
          rel="prev"
          className="rounded-xl border border-line px-4 py-2 text-sm font-bold text-ink transition hover:border-primary/40 hover:text-primary"
        >
          قبلی
        </Link>
      ) : (
        <span className="rounded-xl border border-line px-4 py-2 text-sm text-muted/50">
          قبلی
        </span>
      )}
      <span className="text-xs font-semibold text-muted" aria-current="page">
        صفحه‌ی {formatCount(currentPage)} از {formatCount(totalPages)}
      </span>
      {nextHref ? (
        <Link
          href={nextHref}
          rel="next"
          className="rounded-xl border border-line px-4 py-2 text-sm font-bold text-ink transition hover:border-primary/40 hover:text-primary"
        >
          بعدی
        </Link>
      ) : (
        <span className="rounded-xl border border-line px-4 py-2 text-sm text-muted/50">
          بعدی
        </span>
      )}
    </nav>
  );
}
