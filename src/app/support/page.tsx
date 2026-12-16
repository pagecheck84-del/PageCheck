import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { notFound, redirect } from "next/navigation";

export default async function SupportIndexPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  if (session.user.role === "admin") {
    notFound();
  }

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
    take: 15,
  });

  return (
    <main>
      <h1>Support tickets</h1>
      <ul>
        {tickets.map((ticket) => (
          <li key={ticket.id}>
            <a href={`/support/${ticket.id}`}>{ticket.subject}</a>
            {" — "}{ticket.status}; unread replies: {ticket._count.messages}
          </li>
        ))}
      </ul>
    </main>
  );
}
