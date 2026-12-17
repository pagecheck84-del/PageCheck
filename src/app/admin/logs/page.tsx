import { Prisma, UserRole } from "@prisma/client";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import {
  adminActionLabel,
  adminActionOptions,
  adminTargetLabel,
  adminTargetOptions,
} from "@/lib/ui/labels";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const pageSize = 30;

function text(value: string | string[] | undefined, max = 255) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function parseDate(value: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) {
    return undefined;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export default async function AdminLogsPage({ searchParams }: Props) {
  const [session, params] = await Promise.all([
    getCurrentSession(),
    searchParams,
  ]);
  if (!session) {
    redirect("/login");
  }
  if (session.user.role !== UserRole.admin || session.isRestricted) {
    notFound();
  }

  const action = text(params.action, 100);
  const targetType = text(params.target_type, 100);
  const query = text(params.q);
  const from = parseDate(text(params.from, 10));
  const to = parseDate(text(params.to, 10));
  const numericTarget = /^\d+$/u.test(query) ? Number(query) : undefined;
  const where: Prisma.AdminActionWhereInput = {
    ...(action ? { action } : {}),
    ...(targetType ? { targetType } : {}),
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: from } : {}),
            ...(to
              ? { lt: new Date(to.getTime() + 24 * 60 * 60 * 1000) }
              : {}),
          },
        }
      : {}),
    ...(query
      ? {
          OR: [
            { reason: { contains: query, mode: "insensitive" } },
            { admin: { is: { name: { contains: query, mode: "insensitive" } } } },
            { admin: { is: { email: { contains: query, mode: "insensitive" } } } },
            ...(numericTarget ? [{ targetId: numericTarget }] : []),
          ],
        }
      : {}),
  };
  const total = await prisma.adminAction.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const requestedPage = Number(params.page);
  const currentPage =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? Math.min(requestedPage, totalPages)
      : 1;
  const actions = await prisma.adminAction.findMany({
    where,
    include: { admin: { select: { name: true, email: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (currentPage - 1) * pageSize,
    take: pageSize,
  });
  const filterParams = new URLSearchParams();
  for (const [key, value] of Object.entries({
    action,
    target_type: targetType,
    q: query,
    from: text(params.from, 10),
    to: text(params.to, 10),
  })) {
    if (value) {
      filterParams.set(key, value);
    }
  }
  const previous = new URLSearchParams(filterParams);
  const next = new URLSearchParams(filterParams);
  previous.set("page", String(currentPage - 1));
  next.set("page", String(currentPage + 1));

  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-7 lg:px-10">
        <Link href="/admin" className="text-sm font-bold text-primary">بازگشت به مدیریت</Link>
        <header className="my-6">
          <h1 className="text-3xl font-black text-ink">گزارش اقدامات مدیران</h1>
          <p className="mt-2 text-sm leading-7 text-muted">
            تاریخچه‌ی تغییرات مدیریتی برای پیگیری و بررسی.
          </p>
        </header>
        <form method="get" action="/admin/logs" className="mb-5 grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-sm font-semibold">جست‌وجو
            <input name="q" maxLength={255} defaultValue={query} className="mt-1 min-h-10 w-full rounded-lg border border-line px-3" />
          </label>
          <label className="text-sm font-semibold">عملیات
            <select name="action" defaultValue={action} className="mt-1 min-h-10 w-full rounded-lg border border-line bg-white px-3">
              <option value="">همه‌ی عملیات</option>
              {action && !adminActionOptions.includes(action) && (
                <option value={action}>سایر اقدامات</option>
              )}
              {adminActionOptions.map((value) => (
                <option key={value} value={value}>{adminActionLabel(value)}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">نوع هدف
            <select name="target_type" defaultValue={targetType} className="mt-1 min-h-10 w-full rounded-lg border border-line bg-white px-3">
              <option value="">همه‌ی موارد</option>
              {targetType && !adminTargetOptions.includes(targetType) && (
                <option value={targetType}>سایر موارد</option>
              )}
              {adminTargetOptions.map((value) => (
                <option key={value} value={value}>{adminTargetLabel(value)}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">از تاریخ
            <input type="date" name="from" defaultValue={text(params.from, 10)} className="mt-1 min-h-10 w-full rounded-lg border border-line px-3" />
          </label>
          <label className="text-sm font-semibold">تا تاریخ
            <input type="date" name="to" defaultValue={text(params.to, 10)} className="mt-1 min-h-10 w-full rounded-lg border border-line px-3" />
          </label>
          <button className="min-h-10 rounded-lg bg-primary px-4 text-sm font-bold text-white lg:col-span-5">اعمال فیلتر</button>
        </form>

        <section className="rounded-3xl border border-line bg-surface p-5 shadow-sm">
          <p className="mb-4 text-sm text-muted">{total} اقدام</p>
          {actions.length === 0 ? (
            <p className="rounded-xl bg-surface-raised p-4 text-sm text-muted">اقدامی پیدا نشد.</p>
          ) : (
            <ul className="divide-y divide-line">
              {actions.map((entry) => (
                <li key={entry.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap justify-between gap-2">
                    <p className="font-bold text-ink">
                      {adminActionLabel(entry.action)} · {adminTargetLabel(entry.targetType)}{" "}
                      <span dir="ltr">#{entry.targetId}</span>
                    </p>
                    <time className="text-xs text-muted">{entry.createdAt.toLocaleString("fa-IR")}</time>
                  </div>
                  <p className="mt-1 text-sm text-muted">
                    مدیر: {entry.admin?.name ?? "حساب حذف‌شده"}
                    {entry.admin && (
                      <> · <span dir="ltr">{entry.admin.email}</span></>
                    )}
                  </p>
                  {entry.reason && <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-ink">{entry.reason}</p>}
                </li>
              ))}
            </ul>
          )}
          <nav aria-label="صفحه‌بندی" className="mt-6 flex justify-between text-sm font-bold">
            {currentPage > 1 ? <Link href={`/admin/logs?${previous}`} className="text-primary">صفحه‌ی قبل</Link> : <span />}
            {currentPage < totalPages ? <Link href={`/admin/logs?${next}`} className="text-primary">صفحه‌ی بعد</Link> : <span />}
          </nav>
        </section>
      </main>
    </div>
  );
}
