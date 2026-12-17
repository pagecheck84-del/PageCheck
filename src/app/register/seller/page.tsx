import Link from "next/link";
import { AuthPageHeader } from "@/app/_components/AuthPageHeader";
import { Feedback } from "@/app/_components/Feedback";
import { getCurrentSession } from "@/lib/auth/session";
import { getPostLoginDestination } from "@/lib/auth/post-login";
import { redirect } from "next/navigation";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SellerRegisterPage({ searchParams }: Props) {
  const session = await getCurrentSession();
  if (session) {
    redirect(getPostLoginDestination(session.user.role, session.isRestricted));
  }

  const params = await searchParams;

  return (
    <div className="min-h-screen bg-canvas">
      <AuthPageHeader href="/register" label="ثبت‌نام خریدار" />
      <main className="px-4 py-8 sm:px-7 sm:py-12">
        <section className="mx-auto max-w-2xl rounded-[30px] border border-line bg-surface p-5 shadow-[0_24px_70px_-48px_rgba(23,46,42,0.5)] sm:p-8 lg:p-10">
          <p className="text-xs font-bold text-primary">حساب فروشنده</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-ink">
            ثبت‌نام فروشنده
          </h1>
          <p className="mt-3 text-sm leading-7 text-muted">
            حساب بسازید و صفحه‌ی فروشگاه خود را برای تأیید مالکیت معرفی کنید.
          </p>
          <div className="mt-6">
            <Feedback params={params} />
          </div>

          <form
            method="post"
            action="/api/auth/register/seller"
            className="mt-5 grid gap-4 sm:grid-cols-2"
          >
            <label
              htmlFor="seller-name"
              className="block text-sm font-bold text-ink"
            >
              نام و نام خانوادگی
              <input
                id="seller-name"
                name="name"
                required
                maxLength={255}
                autoComplete="name"
                className="mt-2 min-h-12 w-full rounded-xl border border-line bg-surface-raised px-4 text-sm font-normal text-ink"
              />
            </label>
            <label
              htmlFor="seller-email"
              className="block text-sm font-bold text-ink"
            >
              رایانامه
              <input
                id="seller-email"
                name="email"
                type="email"
                dir="ltr"
                required
                maxLength={255}
                autoComplete="email"
                placeholder="name@example.com"
                className="mt-2 min-h-12 w-full rounded-xl border border-line bg-surface-raised px-4 text-left text-sm font-normal text-ink"
              />
            </label>
            <label
              htmlFor="platform"
              className="block text-sm font-bold text-ink"
            >
              بستر فروشگاه
              <select
                id="platform"
                name="platform"
                required
                defaultValue=""
                className="mt-2 min-h-12 w-full rounded-xl border border-line bg-white px-4 text-sm font-normal text-ink"
              >
                <option value="" disabled>
                  یک بستر انتخاب کنید
                </option>
                <option value="instagram">اینستاگرام</option>
                <option value="telegram">تلگرام</option>
              </select>
            </label>
            <label
              htmlFor="handle"
              className="block text-sm font-bold text-ink"
            >
              شناسه‌ی صفحه‌ی فروشگاه
              <input
                id="handle"
                name="handle"
                required
                maxLength={255}
                dir="ltr"
                autoComplete="url"
                placeholder="@shopname"
                className="mt-2 min-h-12 w-full rounded-xl border border-line bg-surface-raised px-4 text-left text-sm font-normal text-ink"
              />
            </label>
            <label
              htmlFor="seller-password"
              className="block text-sm font-bold text-ink"
            >
              گذرواژه
              <input
                id="seller-password"
                name="password"
                type="password"
                dir="ltr"
                required
                minLength={8}
                autoComplete="new-password"
                className="mt-2 min-h-12 w-full rounded-xl border border-line bg-surface-raised px-4 text-left text-sm font-normal text-ink"
              />
            </label>
            <label
              htmlFor="seller-password-confirm"
              className="block text-sm font-bold text-ink"
            >
              تکرار گذرواژه
              <input
                id="seller-password-confirm"
                name="password_confirmation"
                type="password"
                dir="ltr"
                required
                minLength={8}
                autoComplete="new-password"
                className="mt-2 min-h-12 w-full rounded-xl border border-line bg-surface-raised px-4 text-left text-sm font-normal text-ink"
              />
            </label>
            <div className="sm:col-span-2">
              <p className="mb-4 text-xs leading-6 text-muted">
                پس از ساخت حساب، کد تأیید مالکیت برای صفحه‌ی معرفی‌شده نمایش
                داده می‌شود.
              </p>
              <button
                type="submit"
                className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-primary px-5 text-sm font-extrabold text-white shadow-[0_10px_24px_-14px_rgba(8,124,112,0.8)] transition hover:bg-primary-strong sm:w-auto"
              >
                ساخت حساب فروشنده
              </button>
            </div>
          </form>

          <p className="mt-6 text-center text-sm text-muted">
            قبلاً حساب ساخته‌اید؟{" "}
            <Link
              href="/login"
              className="font-bold text-primary hover:underline"
            >
              وارد شوید
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
