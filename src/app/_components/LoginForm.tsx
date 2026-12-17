"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

function messageFor(code: string | null): string | null {
  if (!code) return null;

  const messages: Record<string, string> = {
    invalid_credentials: "رایانامه یا گذرواژه درست نیست. دوباره بررسی کنید.",
    too_many_requests: "تلاش‌های ورود بیش از حد بوده؛ کمی بعد دوباره امتحان کنید.",
    "invalid request origin": "درخواست معتبر نبود. صفحه را تازه‌سازی و دوباره تلاش کنید.",
    logged_out: "با موفقیت از حساب خارج شدید.",
    account_deleted: "حساب شما حذف شد.",
  };

  return messages[code] ?? "ورود انجام نشد. اطلاعات را بررسی و دوباره تلاش کنید.";
}

export function LoginForm({
  initialError,
  initialStatus,
  redirectTo,
}: {
  initialError?: string;
  initialStatus?: string;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(messageFor(initialError ?? null));
  const [success, setSuccess] = useState<string | null>(messageFor(initialStatus ?? null));
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setPending(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { Accept: "application/json" },
        body: new FormData(event.currentTarget),
      });
      const result: unknown = await response.json();

      if (!response.ok) {
        const code =
          result && typeof result === "object" && "error" in result &&
          typeof result.error === "string"
            ? result.error
            : null;
        setError(messageFor(code));
        return;
      }

      const redirectTo =
        result && typeof result === "object" && "redirectTo" in result &&
        typeof result.redirectTo === "string"
          ? result.redirectTo
          : "/profile";
      setSuccess("ورود موفق بود؛ در حال انتقال به حساب شما…");
      router.replace(redirectTo);
      router.refresh();
    } catch {
      setError("ارتباط برقرار نشد. اینترنت را بررسی و دوباره تلاش کنید.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-busy={pending}
      className="space-y-5"
    >
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm leading-6 text-danger"
        >
          <span aria-hidden="true" className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-current text-xs font-bold">!</span>
          <p>{error}</p>
        </div>
      )}
      {success && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm leading-6 text-primary-strong"
        >
          <span aria-hidden="true" className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-current text-xs font-bold">✓</span>
          <p>{success}</p>
        </div>
      )}
      {redirectTo && (
        <input type="hidden" name="redirectTo" value={redirectTo} />
      )}

      <div className="space-y-2">
        <label htmlFor="email" className="block text-sm font-bold text-ink">
          رایانامه
        </label>
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-muted"
          >
            <svg viewBox="0 0 24 24" fill="none" className="size-5">
              <rect x="3.5" y="5" width="17" height="14" rx="3" stroke="currentColor" strokeWidth="1.6" />
              <path d="m5 7 7 5.5L19 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <input
            id="email"
            name="email"
            type="email"
            dir="ltr"
            autoComplete="username"
            autoFocus
            required
            maxLength={255}
            placeholder="name@example.com"
            className="h-[54px] w-full rounded-2xl border border-line bg-surface-raised px-12 text-left text-[15px] text-ink outline-none transition placeholder:text-[#a3b0ac] hover:border-[#c5d5cd] focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/10"
          />
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="password" className="text-sm font-bold text-ink">
            گذرواژه
          </label>
          <a
            href="/forgot-password"
            className="rounded-md text-xs font-semibold text-primary transition hover:text-primary-strong hover:underline"
          >
            فراموش کرده‌اید؟
          </a>
        </div>
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-muted"
          >
            <svg viewBox="0 0 24 24" fill="none" className="size-5">
              <rect x="4.5" y="10" width="15" height="11" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
              <path d="M8 10V7a4 4 0 1 1 8 0v3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M12 14v3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </span>
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            dir="ltr"
            autoComplete="current-password"
            required
            className="h-[54px] w-full rounded-2xl border border-line bg-surface-raised px-12 text-left text-[15px] tracking-wide text-ink outline-none transition placeholder:text-[#a3b0ac] hover:border-[#c5d5cd] focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/10"
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "پنهان کردن گذرواژه" : "نمایش گذرواژه"}
            className="absolute end-3 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-primary-soft hover:text-primary"
          >
            {showPassword ? (
              <svg viewBox="0 0 24 24" fill="none" className="size-5">
                <path d="M3 3 21 21M10.6 10.7a2 2 0 0 0 2.7 2.7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                <path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c5.5 0 9 5.2 9 7 0 .7-.7 1.8-1.9 2.9M6.2 6.3C4.2 7.6 3 9.5 3 12c0 1.8 3.5 7 9 7 1.5 0 2.8-.4 3.9-1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" className="size-5">
                <path d="M3 12s3.2-7 9-7 9 7 9 7-3.2 7-9 7-9-7-9-7Z" stroke="currentColor" strokeWidth="1.6" />
                <circle cx="12" cy="12" r="2.5" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            )}
          </button>
        </div>
      </div>

      <label className="flex w-fit cursor-pointer items-center gap-2.5 py-1 text-sm text-muted">
        <input
          name="remember"
          type="checkbox"
          className="size-4 rounded border-line accent-primary"
        />
        مرا به خاطر بسپار
      </label>

      <button
        type="submit"
        disabled={pending}
        className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl bg-primary px-6 text-[15px] font-extrabold text-white shadow-[0_12px_28px_-14px_rgba(8,124,112,0.85)] transition duration-200 hover:-translate-y-0.5 hover:bg-primary-strong focus-visible:outline-offset-4 disabled:translate-y-0 disabled:cursor-wait disabled:opacity-75"
      >
        {pending ? (
          <>
            <span
              aria-hidden="true"
              className="size-4 animate-spin rounded-full border-2 border-white/35 border-t-white"
            />
            در حال بررسی…
          </>
        ) : (
          <>
            ورود به حساب
            <svg viewBox="0 0 24 24" fill="none" className="size-5">
              <path d="M19 12H5m0 0 5.5-5.5M5 12l5.5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </>
        )}
      </button>
      <p className="text-center text-xs leading-6 text-muted">
        با ورود، تجربه‌های خرید را با اطمینان بیشتری دنبال کنید.
      </p>
    </form>
  );
}
