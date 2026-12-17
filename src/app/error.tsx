"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Brand } from "@/app/_components/Brand";

export default function AppError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("Page rendering failed", error.digest ?? error.name);
  }, [error]);

  return (
    <div className="min-h-screen bg-canvas">
      <header className="relative z-10 border-b border-line/80 bg-canvas/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[76px] max-w-7xl items-center px-4 sm:px-7 lg:px-10">
          <Brand />
        </div>
      </header>
      <main className="px-4 py-16 sm:px-7 sm:py-24">
        <section className="mx-auto max-w-2xl rounded-[28px] border border-line bg-surface p-7 text-center shadow-sm sm:p-10">
          <p className="text-sm font-extrabold text-danger">خطا در بارگذاری</p>
          <h1 className="mt-3 text-3xl font-black tracking-tight text-ink">
            مشکلی پیش آمد
          </h1>
          <p className="mt-3 text-sm leading-7 text-muted">
            صفحه در حال حاضر بارگذاری نشد. دوباره تلاش کنید یا به صفحه‌ی اصلی
            برگردید.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={retry}
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-6 text-sm font-extrabold text-white transition hover:bg-primary-strong"
            >
              تلاش دوباره
            </button>
            <Link
              href="/"
              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-line bg-white px-6 text-sm font-extrabold text-ink transition hover:border-primary/40"
            >
              صفحه‌ی اصلی
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
