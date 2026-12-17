import Link from "next/link";
import { MarkSupportMessagesRead } from "@/app/_components/MarkSupportMessagesRead";
import { Phase6Notice } from "@/app/_components/Phase6Notice";
import { RestrictedSupportHeader } from "@/app/_components/RestrictedSupportHeader";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { isSupportedPlatform } from "@/lib/platforms";
import { prisma } from "@/lib/db";
import { claimStatusLabel } from "@/lib/ui/labels";
import { notFound, redirect } from "next/navigation";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SupportTicketPage({ params, searchParams }: Props) {
  const [session, { id: rawId }, query] = await Promise.all([
    getCurrentSession(),
    params,
    searchParams,
  ]);
  if (!session) {
    redirect("/login");
  }

  if (session.user.role === "admin") {
    notFound();
  }

  const ticketId = Number(rawId);
  if (!Number.isSafeInteger(ticketId) || ticketId < 1) {
    notFound();
  }

  const ticket = await prisma.supportTicket.findFirst({
    where: { id: ticketId, userId: session.userId },
    include: {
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
      {session.isRestricted ? <RestrictedSupportHeader /> : <SiteHeader />}
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-7 lg:px-10">
        <Link href="/support" className="text-sm font-bold text-primary">بازگشت به پشتیبانی</Link>
        <header className="my-6">
          <p className="text-sm font-bold text-primary">درخواست پشتیبانی</p>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-ink">{ticket.subject}</h1>
          <p className="mt-2 text-sm text-muted">
            وضعیت: {ticket.status === "open" ? "باز" : ticket.status === "answered" ? "پاسخ داده‌شده" : "بسته"}
          </p>
        </header>
        <Phase6Notice params={query} />
        {!session.isRestricted && <MarkSupportMessagesRead ticketId={ticketId} />}
        {session.isRestricted && (
          <p className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-warning">
            دسترسی حساب محدود است؛ پیام‌ها فقط قابل مشاهده‌اند. ارسال پیام یا تغییر نشان‌خوانده انجام نمی‌شود.
          </p>
        )}
        {(ticket.page && isSupportedPlatform(ticket.page.platform)) && (
          <p className="mb-4 rounded-xl bg-surface-raised p-3 text-sm text-muted">
            صفحه: {ticket.page.platform === "instagram" ? "اینستاگرام" : "تلگرام"} ·{" "}
            <span dir="ltr">{ticket.page.handle}</span>
          </p>
        )}
        {ticket.review && isSupportedPlatform(ticket.review.page.platform) && (
          <p className="mb-4 rounded-xl bg-surface-raised p-3 text-sm text-muted">
            دیدگاه #{ticket.review.id} ·{" "}
            <span dir="ltr">{ticket.review.page.handle}</span>
          </p>
        )}
        {ticket.claim && isSupportedPlatform(ticket.claim.platform) && (
          <p className="mb-4 rounded-xl bg-surface-raised p-3 text-sm text-muted">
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
                  <time className="text-xs text-muted">
                    {message.createdAt?.toLocaleString("fa-IR")}
                  </time>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-ink">{message.body}</p>
              </li>
            ))}
          </ol>
          {!session.isRestricted && (
            <form
              method="post"
              action={`/api/support/${ticketId}/messages`}
              className="mt-6 space-y-3 border-t border-line pt-5"
            >
              <label className="block text-sm font-semibold text-ink">
                پیام شما (۳ تا ۲۰۰۰ نویسه)
                <textarea
                  name="body"
                  required
                  minLength={3}
                  maxLength={2000}
                  rows={4}
                  className="mt-2 w-full rounded-xl border border-line bg-white px-4 py-3 text-sm leading-7"
                />
              </label>
              <button
                type="submit"
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-white transition hover:bg-primary-strong"
              >
                ارسال پیام
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
