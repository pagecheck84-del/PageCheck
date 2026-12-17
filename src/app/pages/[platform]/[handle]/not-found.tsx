import Link from "next/link";
import { SiteHeader } from "@/app/_components/SiteHeader";

export default function PageProfileNotFound() {
  return (
    <main className="min-h-screen bg-canvas">
      <SiteHeader />
      <section className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-7">
        <p className="text-sm font-extrabold text-primary">پیج‌چک</p>
        <h1 className="mt-3 text-3xl font-black text-ink">
          این صفحه پیدا نشد
        </h1>
        <p className="mt-3 text-sm leading-7 text-muted">
          پیوند را بررسی کنید یا برای جست‌وجوی فروشگاه دیگری به خانه برگردید.
        </p>
        <Link
          href="/"
          className="mt-7 inline-flex min-h-12 items-center justify-center rounded-2xl bg-primary px-6 text-sm font-extrabold text-white transition hover:bg-primary-strong"
        >
          رفتن به جست‌وجو
        </Link>
      </section>
    </main>
  );
}
