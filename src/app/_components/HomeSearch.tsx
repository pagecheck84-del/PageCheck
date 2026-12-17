"use client";

import { useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function HomeSearch({
  initialQuery,
  error,
}: {
  initialQuery: string;
  error: string | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const query = String(formData.get("q") ?? "");
    const destination = query.trim()
      ? `/?q=${encodeURIComponent(query)}`
      : "/";
    startTransition(() => router.push(destination));
  }

  return (
    <div aria-busy={isPending}>
      <form
        role="search"
        action="/"
        method="get"
        onSubmit={handleSubmit}
        className="flex flex-col gap-2 rounded-[22px] border border-line bg-white p-2 shadow-[0_16px_45px_-30px_rgba(13,49,41,0.28)] sm:flex-row sm:items-center"
      >
        <label htmlFor="shop-search" className="sr-only">
          جست‌وجوی فروشگاه
        </label>
        <span
          aria-hidden="true"
          className="hidden w-12 shrink-0 place-items-center text-primary sm:grid"
        >
          <svg viewBox="0 0 24 24" fill="none" className="size-6">
            <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.7" />
            <path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
        </span>
        <input
          id="shop-search"
          name="q"
          type="search"
          defaultValue={initialQuery}
          placeholder="آیدی یا لینک فروشگاه را وارد کنید"
          className="h-12 min-w-0 flex-1 rounded-2xl bg-transparent px-4 text-sm text-ink outline-none placeholder:text-[#97a7a1] sm:h-[58px] sm:px-2"
        />
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-sm font-extrabold text-white shadow-[0_8px_18px_-12px_rgba(8,124,112,0.9)] transition hover:bg-primary-strong focus-visible:outline-offset-4 disabled:cursor-wait disabled:opacity-70 sm:min-h-[58px] sm:px-7"
        >
          {isPending ? "در حال جست‌وجو…" : "جست‌وجو"}
          <svg viewBox="0 0 24 24" fill="none" className="size-4">
            <path d="M19 12H5m0 0 5.5-5.5M5 12l5.5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </form>
      {error ? (
        <p
          className="mt-3 rounded-xl border border-danger/20 bg-[#fff5f4] px-4 py-3 text-xs leading-6 text-danger"
          role="alert"
        >
          {error}
        </p>
      ) : (
        <div className="mt-3 flex items-start gap-3 rounded-xl border border-line/80 bg-white/55 px-4 py-3">
          <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary">
            <svg viewBox="0 0 24 24" fill="none" className="size-4">
              <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.7" />
              <path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </span>
          <span>
            <span className="mt-1 block text-[11px] leading-5 text-muted">
              آیدی یا لینک صفحه‌ی اینستاگرام و تلگرام را جست‌وجو کنید.
            </span>
          </span>
        </div>
      )}
    </div>
  );
}
