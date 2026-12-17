import Link from "next/link";
import { AuthPageHeader } from "@/app/_components/AuthPageHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { getPostLoginDestination } from "@/lib/auth/post-login";
import { redirect } from "next/navigation";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const errorMessages: Record<string, string> = {
  too_many_requests: "درخواست‌های ثبت‌نام بیش از حد بوده؛ کمی بعد دوباره تلاش کنید.",
  invalid_registration_details:
    "اطلاعات واردشده معتبر نیست. نام، رایانامه و گذرواژه را بررسی کنید.",
  email_unavailable:
    "با این رایانامه امکان ثبت حساب نیست یا ارسال رایانامه‌ی تأیید موقتاً در دسترس نیست.",
  "invalid request origin":
    "درخواست معتبر نبود. صفحه را تازه‌سازی کنید و دوباره تلاش کنید.",
};

export default async function RegisterPage({ searchParams }: Props) {
  const session = await getCurrentSession();
  if (session) {
    redirect(getPostLoginDestination(session.user.role, session.isRestricted));
  }

  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : null;
  const errorMessage = error
    ? (errorMessages[error] ??
      "ثبت‌نام انجام نشد. اطلاعات را بررسی و دوباره تلاش کنید.")
    : null;

  return (
    <main className="min-h-screen bg-canvas">
      <AuthPageHeader />

      <section className="relative overflow-hidden px-4 py-8 sm:px-7 sm:py-12 lg:px-10 lg:py-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -end-40 top-20 size-[500px] rounded-full bg-[#d8f1e3]/60 blur-[110px]"
        />
        <div className="relative mx-auto grid max-w-6xl overflow-hidden rounded-[32px] border border-white/80 bg-surface shadow-[0_30px_90px_-56px_rgba(23,46,42,0.45)] lg:min-h-[680px] lg:grid-cols-[0.94fr_1.06fr]">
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
                پیش از خرید،
                <br />
                <span className="text-lime">تجربه‌ی واقعی را بخوان.</span>
              </h1>
              <p className="mt-5 max-w-sm text-sm leading-8 text-[#d0e0d9]">
                حساب خریدار بساز و تجربه‌های دیگران را برای انتخاب مطمئن‌تر
                بخوان و ثبت کن.
              </p>
            </div>

            <div className="relative rounded-[24px] border border-white/10 bg-white/[0.08] p-5">
              <p className="text-sm font-extrabold">با حساب خریدار می‌توانید</p>
              <ul className="mt-4 space-y-3 text-sm text-[#d0e0d9]">
                <li className="flex items-center gap-3">
                  <span className="grid size-7 place-items-center rounded-lg bg-lime/15 text-lime">
                    ✓
                  </span>
                  تجربه‌ی خریدتان را ثبت کنید
                </li>
                <li className="flex items-center gap-3">
                  <span className="grid size-7 place-items-center rounded-lg bg-lime/15 text-lime">
                    ✓
                  </span>
                  پیش از خرید، بررسی‌ها را بخوانید
                </li>
              </ul>
            </div>
            <p className="relative text-xs text-[#a8c7bb]">
              تجربه‌ی واقعی، انتخاب مطمئن‌تر.
            </p>
          </div>

          <div className="flex items-center justify-center px-5 py-8 sm:px-10 sm:py-12 lg:px-12 xl:px-16">
            <div className="w-full max-w-[440px]">
              <div className="mb-6 lg:hidden">
                <span className="mb-4 grid size-12 place-items-center rounded-2xl bg-primary-soft text-primary">
                  <svg viewBox="0 0 24 24" fill="none" className="size-6">
                    <path
                      d="M12 2.8 19 5.6v5.5c0 4.5-2.8 8.2-7 10.1-4.2-1.9-7-5.6-7-10.1V5.6l7-2.8Z"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinejoin="round"
                    />
                    <path
                      d="m8.6 11.9 2.2 2.2 4.8-4.9"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
              </div>
              <p className="text-xs font-bold text-primary">ثبت‌نام خریدار</p>
              <h1 className="mt-2 text-[1.8rem] leading-tight font-black tracking-tight text-ink sm:text-3xl">
                حساب تازه بسازید
              </h1>
              <p className="mt-3 text-sm leading-7 text-muted">
                برای ثبت تجربه‌ی خرید و کمک به انتخاب آگاهانه‌تر، اطلاعات خود را
                وارد کنید.
              </p>

              {errorMessage && (
                <div
                  role="alert"
                  className="mt-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm leading-6 text-danger"
                >
                  <span
                    aria-hidden="true"
                    className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-current text-xs font-bold"
                  >
                    !
                  </span>
                  <p>{errorMessage}</p>
                </div>
              )}

              <form
                method="post"
                action="/api/auth/register"
                className="mt-7 space-y-4"
              >
                <div className="space-y-2">
                  <label htmlFor="name" className="block text-sm font-bold text-ink">
                    نام و نام خانوادگی
                  </label>
                  <input
                    id="name"
                    name="name"
                    required
                    maxLength={255}
                    autoComplete="name"
                    autoFocus
                    className="h-[52px] w-full rounded-2xl border border-line bg-surface-raised px-4 text-[15px] text-ink outline-none transition placeholder:text-[#a3b0ac] hover:border-[#c5d5cd] focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/10"
                    placeholder="نام شما"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="email" className="block text-sm font-bold text-ink">
                    رایانامه
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    dir="ltr"
                    required
                    maxLength={255}
                    autoComplete="email"
                    placeholder="name@example.com"
                    className="h-[52px] w-full rounded-2xl border border-line bg-surface-raised px-4 text-left text-[15px] text-ink outline-none transition placeholder:text-[#a3b0ac] hover:border-[#c5d5cd] focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/10"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label
                      htmlFor="password"
                      className="block text-sm font-bold text-ink"
                    >
                      گذرواژه
                    </label>
                    <input
                      id="password"
                      name="password"
                      type="password"
                      dir="ltr"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      className="h-[52px] w-full rounded-2xl border border-line bg-surface-raised px-4 text-left text-[15px] tracking-wide text-ink outline-none transition hover:border-[#c5d5cd] focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/10"
                    />
                  </div>
                  <div className="space-y-2">
                    <label
                      htmlFor="password_confirmation"
                      className="block text-sm font-bold text-ink"
                    >
                      تکرار گذرواژه
                    </label>
                    <input
                      id="password_confirmation"
                      name="password_confirmation"
                      type="password"
                      dir="ltr"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      className="h-[52px] w-full rounded-2xl border border-line bg-surface-raised px-4 text-left text-[15px] tracking-wide text-ink outline-none transition hover:border-[#c5d5cd] focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/10"
                    />
                  </div>
                </div>
                <p className="-mt-2 text-xs leading-6 text-muted">
                  گذرواژه باید دست‌کم ۸ نویسه داشته باشد.
                </p>

                <button
                  type="submit"
                  className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-[15px] font-extrabold text-white shadow-[0_12px_28px_-14px_rgba(8,124,112,0.85)] transition duration-200 hover:-translate-y-0.5 hover:bg-primary-strong focus-visible:outline-offset-4"
                >
                  ساخت حساب خریدار
                  <svg viewBox="0 0 24 24" fill="none" className="size-5">
                    <path
                      d="M19 12H5m0 0 5.5-5.5M5 12l5.5 5.5"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </form>

              <div className="my-7 flex items-center gap-3 text-xs text-[#9aa9a3]">
                <span className="h-px flex-1 bg-line" />
                فروشنده هستید؟
                <span className="h-px flex-1 bg-line" />
              </div>
              <Link
                href="/register/seller"
                className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-line bg-white px-3 text-sm font-bold text-ink transition hover:border-primary/40 hover:bg-primary-soft/40"
              >
                ثبت‌نام به‌عنوان فروشنده
              </Link>
              <p className="mt-6 text-center text-sm text-muted">
                قبلاً حساب ساخته‌اید؟{" "}
                <Link
                  href="/login"
                  className="font-bold text-primary transition hover:text-primary-strong hover:underline"
                >
                  وارد شوید
                </Link>
              </p>
            </div>
          </div>
        </div>
        <p className="relative mx-auto mt-6 max-w-6xl text-center text-xs text-muted">
          پس از ثبت‌نام، رایانامه‌ی تأیید حساب برای شما فرستاده می‌شود.
        </p>
      </section>
    </main>
  );
}
