import Link from "next/link";
import { AuthPageHeader } from "@/app/_components/AuthPageHeader";
import { Feedback } from "@/app/_components/Feedback";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function VerifyEmailPage({ searchParams }: Props) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";

  return (
    <div className="min-h-screen bg-canvas">
      <AuthPageHeader />
      <main className="px-4 py-10 sm:px-7 sm:py-16">
        <section className="mx-auto max-w-xl rounded-[28px] border border-line bg-surface p-5 shadow-[0_24px_70px_-48px_rgba(23,46,42,0.5)] sm:p-8">
          <div className="mb-6 grid size-12 place-items-center rounded-2xl bg-primary-soft text-primary">
            <svg viewBox="0 0 24 24" fill="none" className="size-6">
              <path
                d="M4 6.5h16v11H4z"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path
                d="m5 7.5 7 5.5 7-5.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <p className="text-xs font-bold text-primary">تأیید حساب</p>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-ink sm:text-3xl">
            رایانامه‌ی خود را تأیید کنید
          </h1>
          <p className="mt-3 text-sm leading-7 text-muted">
            برای فعال‌کردن حساب، پیوندی را که به رایانامه‌ی شما فرستاده شده
            تأیید کنید. اگر پیوندی ندارید، می‌توانید آن را دوباره درخواست کنید.
          </p>

          <div className="mt-6">
            <Feedback params={params} />
          </div>

          <form
            method="post"
            action="/api/auth/verify-email"
            className="mt-5"
          >
            <input type="hidden" name="token" value={token} />
            <button
              type="submit"
              disabled={!token}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-primary px-5 text-sm font-extrabold text-white transition hover:bg-primary-strong disabled:cursor-not-allowed disabled:opacity-50"
            >
              تأیید رایانامه
            </button>
          </form>

          <form
            method="post"
            action="/api/auth/resend-verification"
            className="mt-3"
          >
            <button
              type="submit"
              className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-line bg-white px-5 text-sm font-bold text-ink transition hover:border-primary/40 hover:bg-primary-soft/40"
            >
              ارسال دوباره‌ی پیوند تأیید
            </button>
          </form>
          <p className="mt-6 text-center text-sm text-muted">
            <Link
              href="/profile"
              className="font-bold text-primary hover:underline"
            >
              بازگشت به نمایه
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
