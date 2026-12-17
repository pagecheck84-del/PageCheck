import Link from "next/link";
import type { PublicPageSummary } from "@/lib/pages/queries";
import {
  formatCount,
  formatRating,
  platformLabel,
} from "@/lib/pages/presentation";

export function PageCard({ page }: { page: PublicPageSummary }) {
  return (
    <article className="group rounded-[24px] border border-line bg-white shadow-[0_12px_36px_-28px_rgba(23,46,42,0.38)] transition duration-200 hover:-translate-y-0.5 hover:border-[#c5ded1] hover:shadow-[0_20px_44px_-30px_rgba(23,46,42,0.4)]">
      <Link
        href={`/pages/${page.platform}/${encodeURIComponent(page.handle)}`}
        className="block rounded-[24px] p-5 focus-visible:outline-offset-4 sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="truncate text-lg font-extrabold text-ink" dir="ltr">
              @{page.handle}
            </p>
            <p className="mt-1 text-sm font-semibold text-primary">
              {platformLabel(page.platform)}
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-primary-soft px-3 py-1.5 text-xs font-bold text-primary-strong">
            {formatCount(page.reviewCount)} بررسی
          </span>
        </div>
        <div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-sm">
          <span className="text-muted">میانگین امتیاز</span>
          <span className="font-extrabold text-ink">
            {formatRating(page.averageRating)}
          </span>
        </div>
        <span className="sr-only">مشاهده‌ی تجربه‌های خرید</span>
      </Link>
    </article>
  );
}
