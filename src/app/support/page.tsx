import Link from "next/link";
import { Phase6Notice } from "@/app/_components/Phase6Notice";
import { RestrictedSupportHeader } from "@/app/_components/RestrictedSupportHeader";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { notFound, redirect } from "next/navigation";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const pageSize = 15;

export default async function SupportIndexPage({ searchParams }: Props) {
  const [session, params] = await Promise.all([
    getCurrentSession(),
    searchParams,
  ]);
  if (!session) {
    redirect("/login");
  }
  if (session.user.role === "admin") {
    notFound();
  }

  const requestedPage = Number(params.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0
    ? requestedPage
    : 1;
  const tickets = await prisma.supportTicket.findMany({
    where: { userId: session.userId },
    include: {
      _count: {
        select: {
          messages: {
            where: { isAdmin: true, readAt: null },
          },
        },
      },
    },
    orderBy: { lastMessageAt: "desc" },
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  const total = await prisma.supportTicket.count({
    where: { userId: session.userId },
  });
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const previous = new URLSearchParams({ page: String(Math.max(1, page - 1)) });
  const next = new URLSearchParams({ page: String(page + 1) });

  return (
    <div className="min-h-screen bg-canvas">
      {session.isRestricted ? <RestrictedSupportHeader /> : <SiteHeader />}
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-7 lg:px-10">
        <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-primary">همراهی پیج‌چک</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-ink">
              پشتیبانی
            </h1>
          </div>
          {!session.isRestricted && (
            <Link
              href="/support/new"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-white transition hover:bg-primary-strong"
            >
              درخواست تازه
            </Link>
          )}
        </header>
        <Phase6Notice params={params} />
        {session.isRestricted && (
          <p className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-warning">
            دسترسی حساب محدود است. می‌توانید پیام‌های پشتیبانی را بخوانید، اما هیچ تغییری ثبت نمی‌شود و نشان‌خوانده‌ها هم تغییر نمی‌کنند.
          </p>
        )}
        <section className="rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-7">
          <p className="mb-4 text-sm text-muted">{total} درخواست</p>
          {tickets.length === 0 ? (
            <div className="rounded-2xl bg-surface-raised p-5 text-sm leading-7 text-muted">
              هنوز درخواستی ثبت نکرده‌اید.
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {tickets.map((ticket) => (
                <li key={ticket.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
                  <div>
                    <Link
                      href={`/support/${ticket.id}`}
                      className="font-bold text-ink underline decoration-line underline-offset-4 hover:text-primary"
                    >
                      {ticket.subject}
                    </Link>
                    <p className="mt-1 text-xs text-muted">
                      {ticket.status === "open" ? "باز" : ticket.status === "answered" ? "پاسخ داده‌شده" : "بسته"}
                      {" · "}
                      {ticket._count.messages} پاسخ خوانده‌نشده
                    </p>
                  </div>
                  <time className="text-xs text-muted">
                    {ticket.lastMessageAt.toLocaleDateString("fa-IR")}
                  </time>
                </li>
              ))}
            </ul>
          )}
          <nav aria-label="صفحه‌بندی" className="mt-6 flex justify-between text-sm font-bold">
            {page > 1 ? <Link href={`/support?${previous}`} className="text-primary">صفحه‌ی قبل</Link> : <span />}
            {page < totalPages && <Link href={`/support?${next}`} className="text-primary">صفحه‌ی بعد</Link>}
          </nav>
        </section>
      </main>
    </div>
  );
}
