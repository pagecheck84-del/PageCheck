"use client";

import { useState, type FormEvent } from "react";

export function HomeSearch() {
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!query.trim()) {
      setSubmitted(false);
      return;
    }
    setSubmitted(true);
  }

  return (
    <div>
      <form
        role="search"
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
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setSubmitted(false);
          }}
          placeholder="آیدی یا لینک فروشگاه را وارد کنید"
          className="h-12 min-w-0 flex-1 rounded-2xl bg-transparent px-4 text-sm text-ink outline-none placeholder:text-[#97a7a1] sm:h-[58px] sm:px-2"
        />
        <button
          type="submit"
          className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-sm font-extrabold text-white shadow-[0_8px_18px_-12px_rgba(8,124,112,0.9)] transition hover:bg-primary-strong focus-visible:outline-offset-4 sm:min-h-[58px] sm:px-7"
        >
          جست‌وجو
          <svg viewBox="0 0 24 24" fill="none" className="size-4">
            <path d="M19 12H5m0 0 5.5-5.5M5 12l5.5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </form>
      {submitted ? (
        <p
          className="mt-3 rounded-xl border border-[#f1dfbf] bg-[#fff9ed] px-4 py-3 text-xs leading-6 text-[#8a5a21]"
          role="status"
        >
          اتصال جست‌وجوی فروشگاه‌ها در گام بعدی فعال می‌شود.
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
            <span className="block text-xs font-bold text-ink">
              هنوز فروشگاهی جست‌وجو نشده
            </span>
            <span className="mt-1 block text-[11px] leading-5 text-muted">
              آیدی یا لینک اینستاگرام و تلگرام را وارد کنید.
            </span>
          </span>
        </div>
      )}
    </div>
  );
}
