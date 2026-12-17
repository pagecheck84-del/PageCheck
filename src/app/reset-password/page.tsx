import Link from "next/link";
import { AuthPageHeader } from "@/app/_components/AuthPageHeader";
import { Feedback } from "@/app/_components/Feedback";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ResetPasswordPage({ searchParams }: Props) {
  const params = await searchParams;
  const email = typeof params.email === "string" ? params.email : "";
  const token = typeof params.token === "string" ? params.token : "";

  return (
    <div className="min-h-screen bg-canvas">
      <AuthPageHeader />
      <main className="px-4 py-10 sm:px-7 sm:py-16">
        <section className="mx-auto max-w-xl rounded-[28px] border border-line bg-surface p-5 shadow-[0_24px_70px_-48px_rgba(23,46,42,0.5)] sm:p-8">
          <p className="text-xs font-bold text-primary">بازیابی حساب</p>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-ink sm:text-3xl">
            گذرواژه‌ی تازه بسازید
          </h1>
          <p className="mt-3 text-sm leading-7 text-muted">
            گذرواژه‌ی تازه را وارد و برای تأیید دوباره تکرار کنید.
          </p>
          <div className="mt-6">
            <Feedback params={params} />
          </div>
          <form
            method="post"
            action="/api/auth/reset-password"
            className="mt-5 space-y-4"
          >
            <input type="hidden" name="email" value={email} />
            <input type="hidden" name="token" value={token} />
            <label
              htmlFor="password"
              className="block text-sm font-bold text-ink"
            >
              گذرواژه‌ی تازه
              <input
                id="password"
                name="password"
                type="password"
                dir="ltr"
                required
                minLength={8}
                autoComplete="new-password"
                className="mt-2 min-h-[52px] w-full rounded-2xl border border-line bg-surface-raised px-4 text-left text-[15px] text-ink outline-none transition hover:border-[#c5d5cd] focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/10"
              />
            </label>
            <label
              htmlFor="password_confirmation"
              className="block text-sm font-bold text-ink"
            >
              تکرار گذرواژه‌ی تازه
              <input
                id="password_confirmation"
                name="password_confirmation"
                type="password"
                dir="ltr"
                required
                minLength={8}
                autoComplete="new-password"
                className="mt-2 min-h-[52px] w-full rounded-2xl border border-line bg-surface-raised px-4 text-left text-[15px] text-ink outline-none transition hover:border-[#c5d5cd] focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/10"
              />
            </label>
            <button
              type="submit"
              className="inline-flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-primary px-5 text-sm font-extrabold text-white transition hover:bg-primary-strong"
            >
              تغییر گذرواژه
            </button>
          </form>
          <p className="mt-6 text-center text-sm text-muted">
            <Link
              href="/login"
              className="font-bold text-primary hover:underline"
            >
              بازگشت به ورود
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
