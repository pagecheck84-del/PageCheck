import Link from "next/link";
import {
  SupportTicketCategory,
  SupportTicketStatus,
  UserRole,
} from "@prisma/client";
import { Phase6Notice } from "@/app/_components/Phase6Notice";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { isSupportedPlatform } from "@/lib/platforms";
import { prisma } from "@/lib/db";
import { notFound, redirect } from "next/navigation";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const pageSize = 20;
const categoryLabels: Record<SupportTicketCategory, string> = {
  [SupportTicketCategory.general]: "عمومی",
  [SupportTicketCategory.report_problem]: "گزارش مشکل",
  [SupportTicketCategory.claim_help]: "راهنمای مالکیت",
  [SupportTicketCategory.account]: "حساب کاربری",
  [SupportTicketCategory.other]: "سایر",
};
const statusLabels: Record<SupportTicketStatus, string> = {
  [SupportTicketStatus.open]: "باز",
  [SupportTicketStatus.answered]: "پاسخ داده‌شده",
  [SupportTicketStatus.closed]: "بسته",
};

export default async function AdminSupportPage({ searchParams }: Props) {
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

  const query = typeof params.q === "string" ? params.q.trim().slice(0, 255) : "";
  const requestedStatus = params.status;
  const status =
    requestedStatus === SupportTicketStatus.open ||
    requestedStatus === SupportTicketStatus.answered ||
    requestedStatus === SupportTicketStatus.closed
      ? requestedStatus
      : undefined;
  const requestedCategory = params.category;
  const category = Object.values(SupportTicketCategory).find(
    (value) => value === requestedCategory,
  );
  const requestedRole = params.role;
  const role =
    requestedRole === UserRole.buyer || requestedRole === UserRole.seller
      ? requestedRole
      : undefined;
  const where = {
    ...(status ? { status } : {}),
    ...(category ? { category } : {}),
    ...(role ? { user: { is: { role } } } : {}),
    ...(query
      ? {
          OR: [
            { subject: { contains: query, mode: "insensitive" as const } },
            { user: { is: { name: { contains: query, mode: "insensitive" as const } } } },
            { user: { is: { email: { contains: query, mode: "insensitive" as const } } } },
          ],
        }
      : {}),
  };
  const total = await prisma.supportTicket.count({ where });
  const requestedPage = Number(params.page);
  const maxPage = Math.max(1, Math.ceil(total / pageSize));
  const currentPage =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? Math.min(requestedPage, maxPage)
      : 1;
  const tickets = await prisma.supportTicket.findMany({
    where,
    include: {
      user: { select: { name: true, email: true, role: true } },
      page: { select: { platform: true, handle: true } },
      _count: {
        select: {
          messages: { where: { isAdmin: false, readAt: null } },
        },
      },
    },
    orderBy: { lastMessageAt: "desc" },
    skip: (currentPage - 1) * pageSize,
    take: pageSize,
  });
  const filters = new URLSearchParams();
  if (query) filters.set("q", query);
  if (status) filters.set("status", status);
  if (category) filters.set("category", category);
  if (role) filters.set("role", role);
  const previous = new URLSearchParams(filters);
  previous.set("page", String(currentPage - 1));
  const next = new URLSearchParams(filters);
  next.set("page", String(currentPage + 1));

  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-7 lg:px-10">
        <header className="mb-7">
          <p className="text-sm font-bold text-primary">مدیریت</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-ink">درخواست‌های پشتیبانی</h1>
          <nav className="mt-4 flex flex-wrap gap-4 text-sm font-bold">
            <Link href="/admin/claims" className="text-primary">صف مالکیت صفحه‌ها</Link>
            <Link href="/admin/users" className="text-primary">مدیریت کاربران</Link>
          </nav>
        </header>
        <Phase6Notice params={params} />
        <form method="get" action="/admin/support" className="mb-5 grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-sm font-semibold">
            جست‌وجو
            <input name="q" maxLength={255} defaultValue={query} className="mt-1 min-h-10 w-full rounded-lg border border-line px-3" />
          </label>
          <label className="text-sm font-semibold">
            وضعیت
            <select name="status" defaultValue={status ?? ""} className="mt-1 min-h-10 w-full rounded-lg border border-line bg-white px-3">
              <option value="">همه</option>
              {Object.values(SupportTicketStatus).map((value) => (
                <option key={value} value={value}>{statusLabels[value]}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">
            دسته‌بندی
            <select name="category" defaultValue={category ?? ""} className="mt-1 min-h-10 w-full rounded-lg border border-line bg-white px-3">
              <option value="">همه</option>
              {Object.values(SupportTicketCategory).map((value) => (
                <option key={value} value={value}>{categoryLabels[value]}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">
            نقش
            <select name="role" defaultValue={role ?? ""} className="mt-1 min-h-10 w-full rounded-lg border border-line bg-white px-3">
              <option value="">همه</option>
              <option value={UserRole.buyer}>خریدار</option>
              <option value={UserRole.seller}>فروشنده</option>
            </select>
          </label>
          <button type="submit" className="mt-auto inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-bold text-white">
            اعمال فیلتر
          </button>
        </form>

        <section className="rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-7">
          <p className="mb-4 text-sm text-muted">{total} درخواست</p>
          {tickets.length === 0 ? (
            <p className="rounded-2xl bg-surface-raised p-5 text-sm text-muted">درخواستی پیدا نشد.</p>
          ) : (
            <ul className="divide-y divide-line">
              {tickets.map((ticket) => (
                <li key={ticket.id} className="flex flex-wrap items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
                  <div>
                    <Link href={`/admin/support/${ticket.id}`} className="font-bold text-ink underline decoration-line underline-offset-4 hover:text-primary">
                      {ticket.subject}
                    </Link>
                    <p className="mt-1 text-sm text-muted">
                      {ticket.user.name} ·{" "}
                      <span dir="ltr">{ticket.user.email}</span> ·{" "}
                      {ticket.user.role === "buyer" ? "خریدار" : "فروشنده"}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {categoryLabels[ticket.category]} · {statusLabels[ticket.status]}
                      {ticket.page && isSupportedPlatform(ticket.page.platform) && (
                        <> · <span dir="ltr">{ticket.page.handle}</span></>
                      )}
                    </p>
                  </div>
                  <div className="text-left">
                    <p className="text-xs text-muted">{ticket._count.messages} پیام نخوانده</p>
                    <time className="mt-1 block text-xs text-muted">{ticket.lastMessageAt.toLocaleDateString("fa-IR")}</time>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <nav aria-label="صفحه‌بندی" className="mt-6 flex justify-between text-sm font-bold">
            {currentPage > 1 ? <Link href={`/admin/support?${previous}`} className="text-primary">صفحه‌ی قبل</Link> : <span />}
            {currentPage < maxPage && <Link href={`/admin/support?${next}`} className="text-primary">صفحه‌ی بعد</Link>}
          </nav>
        </section>
      </main>
    </div>
  );
}
