import Link from "next/link";
import { Prisma, UserRole } from "@prisma/client";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { notFound, redirect } from "next/navigation";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const pageSize = 20;

const roleLabels: Record<UserRole, string> = {
  [UserRole.buyer]: "خریدار",
  [UserRole.seller]: "فروشنده",
  [UserRole.admin]: "مدیر",
};

function dateLabel(value: Date): string {
  return new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium" }).format(value);
}

export default async function AdminUsersPage({ searchParams }: Props) {
  const [session, params] = await Promise.all([getCurrentSession(), searchParams]);
  if (!session) {
    redirect("/login");
  }
  if (session.user.role !== "admin" || session.isRestricted) {
    notFound();
  }

  const query = typeof params.q === "string" ? params.q.trim().slice(0, 255) : "";
  const requestedRole = params.role;
  const role: UserRole | undefined =
    requestedRole === UserRole.buyer ||
    requestedRole === UserRole.seller ||
    requestedRole === UserRole.admin
      ? requestedRole
      : undefined;
  const requestedStatus = params.status;
  const status =
    requestedStatus === "active" || requestedStatus === "banned"
      ? requestedStatus
      : undefined;
  const where: Prisma.UserWhereInput = {
    ...(role ? { role } : {}),
    ...(status ? { bannedAt: status === "active" ? null : { not: null } } : {}),
    ...(query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" as const } },
            { email: { contains: query, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const total = await prisma.user.count({ where });
  const requestedPage = Number(params.page);
  const maxPage = Math.max(1, Math.ceil(total / pageSize));
  const currentPage =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? Math.min(requestedPage, maxPage)
      : 1;
  const users = await prisma.user.findMany({
    where,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      bannedAt: true,
      _count: { select: { reviews: true, claimedPages: true } },
    },
    orderBy: { id: "desc" },
    skip: (currentPage - 1) * pageSize,
    take: pageSize,
  });
  const filters = new URLSearchParams();
  if (query) filters.set("q", query);
  if (role) filters.set("role", role);
  if (status) filters.set("status", status);
  const previous = new URLSearchParams(filters);
  previous.set("page", String(currentPage - 1));
  const next = new URLSearchParams(filters);
  next.set("page", String(currentPage + 1));

  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-7 lg:px-10">
        <header className="mb-7">
          <Link
            href="/admin"
            className="text-sm font-bold text-primary transition hover:text-primary-strong"
          >
            بازگشت به نمای کلی مدیریت
          </Link>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-primary">مدیریت پیج‌چک</p>
              <h1 className="mt-2 text-3xl font-black tracking-tight text-ink">
                کاربران
              </h1>
              <p className="mt-2 text-sm leading-7 text-muted">
                جست‌وجو و بررسی وضعیت حساب‌ها و فعالیت کاربران.
              </p>
            </div>
            <nav
              aria-label="ابزارهای مدیریت"
              className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-bold"
            >
              <Link href="/admin/review-risk" className="text-primary">
                صف ریسک و گزارش‌ها
              </Link>
              <Link href="/admin/claims" className="text-primary">
                ادعاهای مالکیت
              </Link>
              <Link href="/admin/support" className="text-primary">
                پشتیبانی
              </Link>
            </nav>
          </div>
        </header>

        <form
          method="get"
          action="/admin/users"
          className="mb-6 grid gap-3 rounded-3xl border border-line bg-surface p-4 shadow-sm sm:grid-cols-2 sm:p-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
        >
          <label className="text-sm font-bold text-ink">
            جست‌وجوی نام یا ایمیل
            <input
              name="q"
              maxLength={255}
              defaultValue={query}
              placeholder="مثلاً نام یا آدرس ایمیل"
              className="mt-1.5 min-h-11 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal text-ink placeholder:text-muted/70"
            />
          </label>
          <label className="text-sm font-bold text-ink">
            نقش کاربر
            <select
              name="role"
              defaultValue={role ?? ""}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal text-ink"
            >
              <option value="">همه‌ی نقش‌ها</option>
              <option value={UserRole.buyer}>خریدار</option>
              <option value={UserRole.seller}>فروشنده</option>
              <option value={UserRole.admin}>مدیر</option>
            </select>
          </label>
          <label className="text-sm font-bold text-ink">
            وضعیت حساب
            <select
              name="status"
              defaultValue={status ?? ""}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal text-ink"
            >
              <option value="">همه‌ی وضعیت‌ها</option>
              <option value="active">فعال</option>
              <option value="banned">مسدود</option>
            </select>
          </label>
          <button
            type="submit"
            className="mt-auto inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-extrabold text-white shadow-[0_10px_24px_-14px_rgba(8,124,112,0.8)] transition hover:bg-primary-strong"
          >
            اعمال فیلتر
          </button>
        </form>

        <section className="rounded-3xl border border-line bg-surface p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              <strong className="font-extrabold text-ink">{total}</strong>{" "}
              کاربر
              {query || role || status ? " مطابق فیلترها" : ""}
            </p>
            <p className="text-xs font-semibold text-muted">
              صفحه‌ی {currentPage} از {maxPage}
            </p>
          </div>

          {users.length > 0 ? (
            <ul className="space-y-3">
              {users.map((user) => (
                <li key={user.id}>
                  <article className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-4 transition hover:border-primary/35 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/admin/users/${user.id}`}
                          className="break-all text-base font-extrabold text-ink underline decoration-line underline-offset-4 transition hover:text-primary"
                        >
                          {user.name}
                        </Link>
                        <span className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-bold text-primary-strong">
                          {roleLabels[user.role]}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                            user.bannedAt
                              ? "bg-red-50 text-danger"
                              : "bg-emerald-50 text-primary-strong"
                          }`}
                        >
                          {user.bannedAt ? "مسدود" : "فعال"}
                        </span>
                      </div>
                      <p className="mt-1 break-all text-sm text-muted" dir="ltr">
                        {user.email}
                      </p>
                      {user.bannedAt && (
                        <p className="mt-1 text-xs text-danger">
                          مسدودشده در {dateLabel(user.bannedAt)}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center justify-between gap-5 border-t border-line pt-3 text-sm sm:justify-end sm:border-0 sm:pt-0">
                      <p className="text-muted">
                        <span className="font-extrabold text-ink">
                          {user._count.reviews}
                        </span>{" "}
                        بررسی
                      </p>
                      <p className="text-muted">
                        <span className="font-extrabold text-ink">
                          {user._count.claimedPages}
                        </span>{" "}
                        صفحه‌ی مالکیت‌شده
                      </p>
                      <Link
                        href={`/admin/users/${user.id}`}
                        className="rounded-lg px-2 py-2 font-bold text-primary transition hover:bg-primary-soft"
                      >
                        جزئیات
                      </Link>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-2xl border border-dashed border-line bg-surface-raised px-5 py-12 text-center">
              <p className="font-extrabold text-ink">کاربری پیدا نشد</p>
              <p className="mt-2 text-sm text-muted">
                فیلترها را تغییر دهید یا جست‌وجوی دیگری انجام دهید.
              </p>
            </div>
          )}

          <nav
            aria-label="صفحه‌بندی کاربران"
            className="mt-5 flex items-center justify-between border-t border-line pt-4 text-sm font-bold"
          >
            {currentPage > 1 ? (
              <Link
                href={`/admin/users?${previous}`}
                className="rounded-lg px-3 py-2 text-primary transition hover:bg-primary-soft"
              >
                صفحه‌ی قبل
              </Link>
            ) : (
              <span />
            )}
            {currentPage * pageSize < total ? (
              <Link
                href={`/admin/users?${next}`}
                className="rounded-lg px-3 py-2 text-primary transition hover:bg-primary-soft"
              >
                صفحه‌ی بعد
              </Link>
            ) : (
              <span />
            )}
          </nav>
        </section>
      </main>
    </div>
  );
}
