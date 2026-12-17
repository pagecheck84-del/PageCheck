import Link from "next/link";
import { Feedback } from "@/app/_components/Feedback";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { userRoleLabel } from "@/lib/ui/labels";
import { redirect } from "next/navigation";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ProfilePage({ searchParams }: Props) {
  const [session, params] = await Promise.all([getCurrentSession(), searchParams]);
  if (!session) {
    redirect("/login");
  }

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: session.userId },
    select: { name: true, email: true, emailVerifiedAt: true, role: true },
  });
  const emailStatus = user.emailVerifiedAt
    ? "رایانامه تأییدشده"
    : "رایانامه تأییدنشده";

  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-7 lg:px-10">
        <header className="mb-7">
          <p className="text-sm font-bold text-primary">حساب کاربری</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-ink">
            نمایه‌ی من
          </h1>
          <p className="mt-2 text-sm leading-7 text-muted">
            اطلاعات حساب و دسترسی‌های خود را مدیریت کنید.
          </p>
        </header>

        <Feedback params={params} />

        <section className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-6">
          <div className="min-w-0">
            <p className="break-words text-xl font-extrabold text-ink">
              {user.name}
            </p>
            <p className="mt-1 break-all text-sm text-muted" dir="ltr">
              {user.email}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full bg-primary-soft px-3 py-1.5 text-xs font-bold text-primary-strong">
              {userRoleLabel(user.role)}
            </span>
            <span
              className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                user.emailVerifiedAt
                  ? "bg-emerald-50 text-primary-strong"
                  : "bg-amber-50 text-warning"
              }`}
            >
              {emailStatus}
            </span>
          </div>
          {!user.emailVerifiedAt && (
            <Link
              href="/verify-email"
              className="text-sm font-bold text-primary underline underline-offset-4"
            >
              تأیید رایانامه
            </Link>
          )}
          {user.role === "admin" && (
            <Link
              href="/admin/users"
              className="text-sm font-bold text-primary underline underline-offset-4"
            >
              مدیریت کاربران
            </Link>
          )}
          {user.role === "seller" && (
            <Link
              href="/seller/dashboard"
              className="text-sm font-bold text-primary underline underline-offset-4"
            >
              رفتن به پنل فروشنده
            </Link>
          )}
          {user.role !== "admin" && (
            <Link
              href="/support"
              className="text-sm font-bold text-primary underline underline-offset-4"
            >
              پشتیبانی
            </Link>
          )}
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <form
            method="post"
            action="/api/auth/profile"
            className="space-y-4 rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-6"
          >
            <div>
              <h2 className="text-lg font-extrabold text-ink">
                اطلاعات نمایه
              </h2>
              <p className="mt-1 text-sm leading-6 text-muted">
                نام و رایانامه‌ی حساب خود را به‌روز کنید.
              </p>
            </div>
            <label
              htmlFor="profile-name"
              className="block text-sm font-bold text-ink"
            >
              نام و نام خانوادگی
              <input
                id="profile-name"
                name="name"
                required
                maxLength={255}
                defaultValue={user.name}
                autoComplete="name"
                className="mt-2 min-h-12 w-full rounded-xl border border-line bg-white px-4 text-sm font-normal text-ink"
              />
            </label>
            <label
              htmlFor="profile-email"
              className="block text-sm font-bold text-ink"
            >
              رایانامه
              <input
                id="profile-email"
                name="email"
                type="email"
                required
                maxLength={255}
                defaultValue={user.email}
                autoComplete="email"
                dir="ltr"
                className="mt-2 min-h-12 w-full rounded-xl border border-line bg-white px-4 text-left text-sm font-normal text-ink"
              />
            </label>
            <button
              type="submit"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-white transition hover:bg-primary-strong"
            >
              ذخیره‌ی اطلاعات
            </button>
          </form>

          <form
            method="post"
            action="/api/auth/password"
            className="space-y-4 rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-6"
          >
            <div>
              <h2 className="text-lg font-extrabold text-ink">
                تغییر گذرواژه
              </h2>
              <p className="mt-1 text-sm leading-6 text-muted">
                برای تغییر گذرواژه، ابتدا گذرواژه‌ی فعلی را وارد کنید.
              </p>
            </div>
            <label
              htmlFor="current-password"
              className="block text-sm font-bold text-ink"
            >
              گذرواژه‌ی فعلی
              <input
                id="current-password"
                name="current_password"
                type="password"
                required
                autoComplete="current-password"
                dir="ltr"
                className="mt-2 min-h-12 w-full rounded-xl border border-line bg-white px-4 text-left text-sm font-normal text-ink"
              />
            </label>
            <label
              htmlFor="new-password"
              className="block text-sm font-bold text-ink"
            >
              گذرواژه‌ی تازه
              <input
                id="new-password"
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                dir="ltr"
                className="mt-2 min-h-12 w-full rounded-xl border border-line bg-white px-4 text-left text-sm font-normal text-ink"
              />
            </label>
            <label
              htmlFor="confirm-new-password"
              className="block text-sm font-bold text-ink"
            >
              تکرار گذرواژه‌ی تازه
              <input
                id="confirm-new-password"
                name="password_confirmation"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                dir="ltr"
                className="mt-2 min-h-12 w-full rounded-xl border border-line bg-white px-4 text-left text-sm font-normal text-ink"
              />
            </label>
            <button
              type="submit"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-white transition hover:bg-primary-strong"
            >
              به‌روزرسانی گذرواژه
            </button>
          </form>

          <section className="rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-6 lg:col-span-2">
            <h2 className="text-lg font-extrabold text-ink">نشست‌ها و خروج</h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              نشست‌های فعال را بررسی کنید یا از حساب خارج شوید.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/profile/sessions"
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-white px-5 text-sm font-bold text-ink transition hover:border-primary/40"
              >
                مدیریت نشست‌ها
              </Link>
              <form method="post" action="/api/auth/logout">
                <button
                  type="submit"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-white px-5 text-sm font-bold text-ink transition hover:border-primary/40"
                >
                  خروج از حساب
                </button>
              </form>
            </div>
          </section>

          <form
            method="post"
            action="/api/auth/profile/delete"
            className="space-y-4 rounded-3xl border border-red-200 bg-red-50/60 p-5 sm:p-6 lg:col-span-2"
          >
            <div>
              <h2 className="text-lg font-extrabold text-danger">
                حذف حساب کاربری
              </h2>
              <p className="mt-1 text-sm leading-6 text-muted">
                برای تأیید حذف، گذرواژه‌ی فعلی خود را وارد کنید.
              </p>
            </div>
            <label
              htmlFor="delete-password"
              className="block max-w-md text-sm font-bold text-ink"
            >
              گذرواژه‌ی فعلی
              <input
                id="delete-password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                dir="ltr"
                className="mt-2 min-h-12 w-full rounded-xl border border-line bg-white px-4 text-left text-sm font-normal text-ink"
              />
            </label>
            <button
              type="submit"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-danger px-5 text-sm font-bold text-white transition hover:bg-red-800"
            >
              حذف حساب
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
