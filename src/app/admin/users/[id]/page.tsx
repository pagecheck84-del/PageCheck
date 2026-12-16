import { Feedback } from "@/app/_components/Feedback";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { notFound, redirect } from "next/navigation";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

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
    <main>
      <h1>User #{user.id}: {user.name}</h1>
      <Feedback params={query} />
      <p>{user.email}</p>
      <p>Role: {user.role}</p>
      <p>Status: {user.bannedAt ? `Banned since ${user.bannedAt.toISOString()}` : "Active"}</p>
      {user.banReason && <p>Ban reason: {user.banReason}</p>}
      {user.bannedAt ? (
        <form method="post" action={`/api/admin/users/${user.id}/unban`}>
          <label>
            Reason
            <textarea name="reason" required maxLength={1000} />
          </label>
          <button type="submit">Unban user</button>
        </form>
      ) : (
        <form method="post" action={`/api/admin/users/${user.id}/ban`}>
          <label>
            Reason
            <textarea name="reason" required maxLength={1000} />
          </label>
          <button type="submit">Ban user</button>
        </form>
      )}
      <h2>Audit history</h2>
      <ul>
        {user.adminActions.map((action) => (
          <li key={action.id}>
            {action.action} — {action.admin?.name ?? "Deleted admin"} — {action.reason}
          </li>
        ))}
      </ul>
    </main>
  );
}
