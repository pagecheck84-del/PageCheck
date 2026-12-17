import Link from "next/link";
import { LoginForm } from "@/app/_components/LoginForm";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { getPostLoginDestination } from "@/lib/auth/post-login";
import { redirect } from "next/navigation";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LoginPage({ searchParams }: Props) {
  const session = await getCurrentSession();
  if (session) {
    redirect(getPostLoginDestination(session.user.role, session.isRestricted));
  }

  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : undefined;
  const status = typeof params.status === "string" ? params.status : undefined;

  return (
    <main className="min-h-screen bg-canvas">
      <SiteHeader />
      <section className="relative overflow-hidden px-4 py-9 sm:px-7 sm:py-14 lg:px-10 lg:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -end-40 top-20 size-[500px] rounded-full bg-[#d8f1e3]/60 blur-[110px]"
        />
        <div className="relative mx-auto grid max-w-6xl overflow-hidden rounded-[32px] border border-white/80 bg-surface shadow-[0_30px_90px_-56px_rgba(23,46,42,0.45)] lg:min-h-[650px] lg:grid-cols-[0.94fr_1.06fr]">
          <div className="relative hidden overflow-hidden bg-[#103c36] p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
            <div
              aria-hidden="true"
              className="absolute -end-36 -top-24 size-[430px] rounded-full border border-white/10"
            />
            <div
              aria-hidden="true"
              className="absolute -end-8 top-[-20px] size-[300px] rounded-full border border-white/10"
            />
            <div className="relative">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3 py-2 text-xs font-semibold text-[#d0e7dc]">
                <span className="size-1.5 rounded-full bg-lime" />
                جامعه‌ی انتخاب‌های آگاهانه
              </div>
              <h1 className="mt-8 max-w-sm text-4xl leading-[1.45] font-black tracking-tight xl:text-[2.7rem]">
                تجربه‌ها را بخوان.
                <br />
                <span className="text-lime">مطمئن‌تر انتخاب کن.</span>
              </h1>
              <p className="mt-5 max-w-sm text-sm leading-8 text-[#d0e0d9]">
                به پیج‌چک برگرد و پیش از خرید، از تجربه‌ی خریداران دیگر کمک
                بگیر.
              </p>
            </div>

            <div className="relative rounded-[24px] border border-white/10 bg-white/[0.08] p-5">
              <p className="text-sm font-extrabold">چرا پیج‌چک؟</p>
              <ul className="mt-4 space-y-3 text-sm text-[#d0e0d9]">
                <li className="flex items-center gap-3">
                  <span className="grid size-7 place-items-center rounded-lg bg-lime/15 text-lime">✓</span>
                  تجربه‌ی خریداران، پیش از تصمیم
                </li>
                <li className="flex items-center gap-3">
                  <span className="grid size-7 place-items-center rounded-lg bg-lime/15 text-lime">✓</span>
                  بررسی روشن فروشگاه‌های آنلاین
                </li>
              </ul>
            </div>
            <p className="relative text-xs text-[#a8c7bb]">
              تجربه‌ی واقعی، انتخاب مطمئن‌تر.
            </p>
          </div>

          <div className="flex items-center justify-center px-5 py-8 sm:px-10 sm:py-12 lg:px-12 xl:px-16">
            <div className="w-full max-w-[430px]">
              <div className="mb-8 lg:hidden">
                <span className="mb-4 grid size-12 place-items-center rounded-2xl bg-primary-soft text-primary">
                  <svg viewBox="0 0 24 24" fill="none" className="size-6">
                    <path d="M12 2.8 19 5.6v5.5c0 4.5-2.8 8.2-7 10.1-4.2-1.9-7-5.6-7-10.1V5.6l7-2.8Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                    <path d="m8.6 11.9 2.2 2.2 4.8-4.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <p className="text-xs font-bold text-primary">خوش برگشتید</p>
              </div>
              <p className="hidden text-xs font-bold text-primary lg:block">
                خوش برگشتید
              </p>
              <h1 className="mt-2 text-[1.8rem] leading-tight font-black tracking-tight text-ink sm:text-3xl">
                وارد حساب‌تان شوید
              </h1>
              <p className="mt-3 text-sm leading-7 text-muted">
                برای ادامه، رایانامه و گذرواژه‌ی خود را وارد کنید.
              </p>

              <div className="mt-8">
                <LoginForm
                  initialError={error}
                  initialStatus={status}
                />
              </div>

              <div className="my-7 flex items-center gap-3 text-xs text-[#9aa9a3]">
                <span className="h-px flex-1 bg-line" />
                هنوز حساب ندارید؟
                <span className="h-px flex-1 bg-line" />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Link
                  href="/register"
                  className="inline-flex min-h-12 items-center justify-center rounded-xl border border-line bg-white px-3 text-sm font-bold text-ink transition hover:border-primary/40 hover:bg-primary-soft/40"
                >
                  ثبت‌نام خریدار
                </Link>
                <Link
                  href="/register/seller"
                  className="inline-flex min-h-12 items-center justify-center rounded-xl border border-line bg-white px-3 text-sm font-bold text-ink transition hover:border-primary/40 hover:bg-primary-soft/40"
                >
                  ثبت‌نام فروشنده
                </Link>
              </div>
            </div>
          </div>
        </div>
        <p className="relative mx-auto mt-6 max-w-6xl text-center text-xs text-muted">
          با ورود، به تجربه‌های خرید شفاف‌تر دسترسی دارید.
        </p>
      </section>
    </main>
  );
}
