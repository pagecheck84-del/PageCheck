"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Brand } from "@/app/_components/Brand";

export default function PageProfileError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("Page profile rendering failed", error.digest ?? error.name);
  }, [error]);

  return (
    <main className="min-h-screen bg-canvas">
      <header className="relative z-10 border-b border-line/80 bg-canvas/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[76px] max-w-7xl items-center px-4 sm:px-7 lg:px-10">
          <Brand />
        </div>
      </header>
      <section className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-7">
        <p className="text-sm font-extrabold text-danger">خطا در بارگذاری</p>
        <h1 className="mt-3 text-3xl font-black text-ink">
          دریافت تجربه‌ها با مشکل روبه‌رو شد
        </h1>
        <p className="mt-3 text-sm leading-7 text-muted">
          دوباره تلاش کنید؛ اطلاعات بررسی‌ها تغییری نکرده است.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={retry}
            className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-primary px-6 text-sm font-extrabold text-white transition hover:bg-primary-strong"
          >
            تلاش دوباره
          </button>
          <Link
            href="/"
            className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-line bg-white px-6 text-sm font-extrabold text-ink transition hover:border-primary/40"
          >
            جست‌وجوی فروشگاه
          </Link>
        </div>
      </section>
    </main>
  );
}
