import Link from "next/link";
import { Feedback } from "@/app/_components/Feedback";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import {
  adminActionLabel,
  adminTargetLabel,
  userRoleLabel,
} from "@/lib/ui/labels";
import { notFound, redirect } from "next/navigation";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function dateLabel(value: Date): string {
  return new Intl.DateTimeFormat("fa-IR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(value);
}

export default async function AdminUserPage({ params, searchParams }: Props) {
  const [session, { id: rawId }, query] = await Promise.all([
    getCurrentSession(),
    params,
    searchParams,
  ]);
  if (!session) {
    redirect("/login");
  }
  if (session.user.role !== "admin" || session.isRestricted) {
    notFound();
  }

  const userId = Number(rawId);
  if (!Number.isSafeInteger(userId) || userId < 1) {
    notFound();
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      bannedAt: true,
      banReason: true,
      adminActions: {
        where: { targetType: "user", targetId: userId },
        orderBy: { createdAt: "desc" },
        take: 20,
        include: { admin: { select: { name: true } } },
      },
    },
  });
  if (!user) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-7 lg:px-10">
        <Link
          href="/admin/users"
          className="text-sm font-bold text-primary transition hover:text-primary-strong"
        >
          بازگشت به فهرست کاربران
        </Link>
        <header className="my-6">
          <p className="text-sm font-bold text-primary">مدیریت کاربران</p>
          <h1 className="mt-2 break-words text-3xl font-black tracking-tight text-ink">
            {user.name}
          </h1>
          <p className="mt-2 text-sm text-muted">
            شناسه‌ی کاربر: <span dir="ltr">{user.id}</span>
          </p>
        </header>
        <Feedback params={query} />

        <section className="rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-bold text-muted">رایانامه</p>
              <p className="mt-1 break-all text-sm font-semibold text-ink" dir="ltr">
                {user.email}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full bg-primary-soft px-3 py-1.5 text-xs font-bold text-primary-strong">
                {userRoleLabel(user.role)}
              </span>
              <span
                className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                  user.bannedAt
                    ? "bg-red-50 text-danger"
                    : "bg-emerald-50 text-primary-strong"
                }`}
              >
                {user.bannedAt ? "مسدود" : "فعال"}
              </span>
            </div>
          </div>
          {user.bannedAt && (
            <p className="mt-4 text-sm text-danger">
              زمان مسدودشدن: {dateLabel(user.bannedAt)}
            </p>
          )}
          {user.banReason && (
            <div className="mt-4 rounded-2xl bg-red-50 p-4">
              <p className="text-xs font-bold text-danger">دلیل مسدودی</p>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-7 text-ink">
                {user.banReason}
              </p>
            </div>
          )}

          <form
            method="post"
            action={`/api/admin/users/${user.id}/${user.bannedAt ? "unban" : "ban"}`}
            className={`mt-5 space-y-3 rounded-2xl p-4 ${
              user.bannedAt ? "bg-primary-soft/50" : "bg-red-50/70"
            }`}
          >
            <label
              htmlFor="reason"
              className="block text-sm font-bold text-ink"
            >
              دلیل {user.bannedAt ? "رفع مسدودی" : "مسدودکردن"} (حداکثر ۱۰۰۰ نویسه)
              <textarea
                id="reason"
                name="reason"
                required
                maxLength={1000}
                rows={3}
                className="mt-2 w-full rounded-xl border border-line bg-white px-4 py-3 text-sm leading-7"
              />
            </label>
            <button
              type="submit"
              className={`inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-bold text-white transition ${
                user.bannedAt
                  ? "bg-primary hover:bg-primary-strong"
                  : "bg-danger hover:bg-red-800"
              }`}
            >
              {user.bannedAt ? "رفع مسدودی حساب" : "مسدودکردن حساب"}
            </button>
          </form>
        </section>

        <section className="mt-6 rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-6">
          <div className="mb-4">
            <h2 className="text-xl font-extrabold text-ink">تاریخچه‌ی اقدامات</h2>
            <p className="mt-1 text-sm text-muted">
              آخرین اقدامات مدیریتی مرتبط با این حساب.
            </p>
          </div>
          {user.adminActions.length === 0 ? (
            <p className="rounded-2xl bg-surface-raised p-5 text-sm text-muted">
              اقدامی برای این حساب ثبت نشده است.
            </p>
          ) : (
            <ol className="space-y-3">
              {user.adminActions.map((action) => (
                <li
                  key={action.id}
                  className="rounded-2xl border border-line bg-white p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-bold text-ink">
                      {adminActionLabel(action.action)} ·{" "}
                      {adminTargetLabel(action.targetType)}{" "}
                      <span dir="ltr">#{action.targetId}</span>
                    </p>
                    <time className="text-xs text-muted">
                      {dateLabel(action.createdAt)}
                    </time>
                  </div>
                  <p className="mt-1 text-sm text-muted">
                    مدیر: {action.admin?.name ?? "حساب حذف‌شده"}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-ink">
                    {action.reason}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>
      </main>
    </div>
  );
}
