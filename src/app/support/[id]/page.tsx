import Link from "next/link";
import { MarkSupportMessagesRead } from "@/app/_components/MarkSupportMessagesRead";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { notFound, redirect } from "next/navigation";

type Props = { params: Promise<{ id: string }> };

export default async function SupportTicketPage({ params }: Props) {
  const [session, { id: rawId }] = await Promise.all([
    getCurrentSession(),
    params,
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
    <main>
      <h1>{ticket.subject}</h1>
      {!session.isRestricted && <MarkSupportMessagesRead ticketId={ticketId} />}
      <p>Status: {ticket.status}</p>
      {ticket.page && <p>Page: {ticket.page.platform} / {ticket.page.handle}</p>}
      {ticket.review && (
        <p>
          Review #{ticket.review.id}: {ticket.review.page.platform} / {ticket.review.page.handle}
        </p>
      )}
      {ticket.claim && (
        <p>
          Claim #{ticket.claim.id}: {ticket.claim.platform} / {ticket.claim.handle} ({ticket.claim.status})
        </p>
      )}
      <ol>
        {ticket.messages.map((message) => (
          <li key={message.id}>
            <p>{message.sender.name}{message.isAdmin ? " (support)" : ""}</p>
            <p>{message.body}</p>
            <time>{message.createdAt?.toISOString()}</time>
          </li>
        ))}
      </ol>
      <p><Link href="/support">Back to support</Link></p>
    </main>
  );
}
