import Link from "next/link";
import { Phase6Notice } from "@/app/_components/Phase6Notice";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { isSupportedPlatform } from "@/lib/platforms";
import { prisma } from "@/lib/db";
import { markUserMessagesRead } from "@/features/support/workflow";
import { claimStatusLabel, userRoleLabel } from "@/lib/ui/labels";
import { notFound, redirect } from "next/navigation";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminSupportTicketPage({
  params,
  searchParams,
}: Props) {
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

  const ticketId = Number(rawId);
  if (!Number.isSafeInteger(ticketId) || ticketId < 1) {
    notFound();
  }
  const ticketExists = await prisma.supportTicket.findUnique({
    where: { id: ticketId },
    select: { id: true },
  });
  if (!ticketExists) {
    notFound();
  }
  await markUserMessagesRead(ticketId);

  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId },
    include: {
      user: { select: { name: true, email: true, role: true } },
      page: { select: { platform: true, handle: true } },
      review: { select: { id: true, page: { select: { platform: true, handle: true } } } },
      claim: { select: { id: true, platform: true, handle: true, status: true } },
      messages: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        include: { sender: { select: { name: true } } },
      },
    },
  });
  if (!ticket) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-7 lg:px-10">
        <Link href="/admin/support" className="text-sm font-bold text-primary">بازگشت به صف پشتیبانی</Link>
        <header className="my-6">
          <p className="text-sm font-bold text-primary">درخواست #{ticket.id}</p>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-ink">{ticket.subject}</h1>
          <p className="mt-2 text-sm text-muted">
            {ticket.user.name} · <span dir="ltr">{ticket.user.email}</span> ·{" "}
            {userRoleLabel(ticket.user.role)} · وضعیت:{" "}
            {ticket.status === "open" ? "باز" : ticket.status === "answered" ? "پاسخ داده‌شده" : "بسته"}
          </p>
        </header>
        <Phase6Notice params={query} />
        {(ticket.page && isSupportedPlatform(ticket.page.platform)) && (
          <p className="mb-3 rounded-xl bg-surface-raised p-3 text-sm text-muted">
            صفحه: {ticket.page.platform === "instagram" ? "اینستاگرام" : "تلگرام"} ·{" "}
            <span dir="ltr">{ticket.page.handle}</span>
          </p>
        )}
        {ticket.review && isSupportedPlatform(ticket.review.page.platform) && (
          <p className="mb-3 rounded-xl bg-surface-raised p-3 text-sm text-muted">
            دیدگاه #{ticket.review.id} ·{" "}
            <span dir="ltr">{ticket.review.page.handle}</span>
          </p>
        )}
        {ticket.claim && isSupportedPlatform(ticket.claim.platform) && (
          <p className="mb-3 rounded-xl bg-surface-raised p-3 text-sm text-muted">
            ادعای مالکیت #{ticket.claim.id} ·{" "}
            <span dir="ltr">{ticket.claim.handle}</span> ·{" "}
            {claimStatusLabel(ticket.claim.status)}
          </p>
        )}
        <section className="rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-7">
          <ol className="space-y-4">
            {ticket.messages.map((message) => (
              <li key={message.id} className="rounded-2xl bg-surface-raised p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-ink">
                    {message.isAdmin ? "پشتیبانی پیج‌چک" : message.sender.name}
                  </p>
                  <time className="text-xs text-muted">{message.createdAt?.toLocaleString("fa-IR")}</time>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-ink">{message.body}</p>
              </li>
            ))}
          </ol>
          <form method="post" action={`/api/admin/support/${ticket.id}/messages`} className="mt-6 space-y-3 border-t border-line pt-5">
            <label className="block text-sm font-semibold text-ink">
              پاسخ پشتیبانی (۳ تا ۲۰۰۰ نویسه)
              <textarea name="body" required minLength={3} maxLength={2000} rows={4} className="mt-2 w-full rounded-xl border border-line bg-white px-4 py-3 leading-7" />
            </label>
            <button type="submit" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-white">
              ارسال پاسخ
            </button>
          </form>
          <form method="post" action={`/api/admin/support/${ticket.id}/status`} className="mt-4">
            <input type="hidden" name="action" value={ticket.status === "closed" ? "reopen" : "close"} />
            <button type="submit" className="inline-flex min-h-10 items-center justify-center rounded-xl border border-line px-4 text-sm font-bold text-ink">
              {ticket.status === "closed" ? "بازگشایی درخواست" : "بستن درخواست"}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
