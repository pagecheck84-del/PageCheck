import Link from "next/link";
import { SiteHeader } from "@/app/_components/SiteHeader";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main className="px-4 py-16 sm:px-7 sm:py-24">
        <section className="mx-auto max-w-2xl rounded-[28px] border border-line bg-surface p-7 text-center shadow-sm sm:p-10">
          <p className="text-sm font-extrabold text-primary">پیج‌چک</p>
          <h1 className="mt-3 text-3xl font-black tracking-tight text-ink">
            این صفحه پیدا نشد
          </h1>
          <p className="mt-3 text-sm leading-7 text-muted">
            نشانی را بررسی کنید یا برای پیدا کردن فروشگاه به صفحه‌ی اصلی برگردید.
          </p>
          <Link
            href="/"
            className="mt-7 inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-6 text-sm font-extrabold text-white transition hover:bg-primary-strong"
          >
            رفتن به صفحه‌ی اصلی
          </Link>
        </section>
      </main>
    </div>
  );
}
