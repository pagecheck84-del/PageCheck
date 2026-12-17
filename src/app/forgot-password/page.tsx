import Link from "next/link";
import { AuthPageHeader } from "@/app/_components/AuthPageHeader";
import { Feedback } from "@/app/_components/Feedback";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ForgotPasswordPage({ searchParams }: Props) {
  const params = await searchParams;

  return (
    <div className="min-h-screen bg-canvas">
      <AuthPageHeader />
      <main className="px-4 py-10 sm:px-7 sm:py-16">
        <section className="mx-auto max-w-xl rounded-[28px] border border-line bg-surface p-5 shadow-[0_24px_70px_-48px_rgba(23,46,42,0.5)] sm:p-8">
          <p className="text-xs font-bold text-primary">بازیابی حساب</p>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-ink sm:text-3xl">
            گذرواژه را فراموش کرده‌اید؟
          </h1>
          <p className="mt-3 text-sm leading-7 text-muted">
            رایانامه‌ی حساب را وارد کنید. اگر حسابی با این نشانی وجود داشته
            باشد، پیوند تغییر گذرواژه برایتان فرستاده می‌شود.
          </p>
          <div className="mt-6">
            <Feedback params={params} />
          </div>
          <form
            method="post"
            action="/api/auth/forgot-password"
            className="mt-5 space-y-4"
          >
            <label
              htmlFor="email"
              className="block text-sm font-bold text-ink"
            >
              رایانامه
              <input
                id="email"
                name="email"
                type="email"
                dir="ltr"
                required
                maxLength={255}
                autoComplete="email"
                placeholder="name@example.com"
                className="mt-2 min-h-[52px] w-full rounded-2xl border border-line bg-surface-raised px-4 text-left text-[15px] text-ink outline-none transition placeholder:text-[#a3b0ac] hover:border-[#c5d5cd] focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/10"
              />
            </label>
            <button
              type="submit"
              className="inline-flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-primary px-5 text-sm font-extrabold text-white shadow-[0_12px_28px_-14px_rgba(8,124,112,0.85)] transition hover:bg-primary-strong"
            >
              فرستادن پیوند بازیابی
            </button>
          </form>
          <p className="mt-6 text-center text-sm text-muted">
            گذرواژه را به خاطر آوردید؟{" "}
            <Link
              href="/login"
              className="font-bold text-primary hover:underline"
            >
              ورود به حساب
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
