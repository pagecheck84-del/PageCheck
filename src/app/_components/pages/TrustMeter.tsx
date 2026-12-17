import type { PublicPageStats } from "@/lib/pages/profile-queries";

export function TrustMeter({ stats }: { stats: PublicPageStats }) {
  return (
    <section className="mt-8 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-extrabold text-ink">
            نتیجه‌ی تجربه‌های خریداران
          </p>
          <p className="mt-1 text-xs text-muted">
            فقط بررسی‌های منتشرشده و بدون نگه‌داشت امتیاز محاسبه می‌شوند.
          </p>
        </div>
        <span className="text-sm font-black text-ink">
          {stats.asExpectedPercent}٪ مطابق انتظار
        </span>
      </div>
      <div
        role="img"
        aria-label={`مطابق انتظار ${stats.asExpectedPercent} درصد، نتیجه‌ی مسئله‌دار ${stats.problemPercent} درصد`}
        className="mt-4 flex h-3 overflow-hidden rounded-full bg-[#f2d9d6]"
      >
        <span
          className="h-full bg-primary"
          style={{ width: `${stats.asExpectedPercent}%` }}
        />
        <span
          className="h-full bg-danger"
          style={{ width: `${stats.problemPercent}%` }}
        />
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
        <span className="inline-flex items-center gap-2">
          <span className="size-2 rounded-full bg-primary" />
          مطابق انتظار · {stats.asExpectedPercent}٪
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="size-2 rounded-full bg-danger" />
          نتیجه‌ی مسئله‌دار · {stats.problemPercent}٪
        </span>
      </div>
    </section>
  );
}
