import Link from "next/link";
import { Prisma, UserRole } from "@prisma/client";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { notFound, redirect } from "next/navigation";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const pageSize = 20;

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
    <main>
      <h1>Manage users</h1>
      <p>
        <Link href="/admin/review-risk">Open anti-fraud moderation queue</Link>
      </p>
      <p className="flex flex-wrap gap-4">
        <Link href="/admin/claims">مدیریت ادعاهای مالکیت</Link>
        <Link href="/admin/support">درخواست‌های پشتیبانی</Link>
      </p>
      <form method="get" action="/admin/users">
        <label>
          Search name or email
          <input name="q" maxLength={255} defaultValue={query} />
        </label>
        <label>
          Role
          <select name="role" defaultValue={role ?? ""}>
            <option value="">All roles</option>
            <option value="buyer">Buyer</option>
            <option value="seller">Seller</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <label>
          Status
          <select name="status" defaultValue={status ?? ""}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="banned">Banned</option>
          </select>
        </label>
        <button type="submit">Filter</button>
      </form>
      <p>{total} users</p>
      <ul>
        {users.map((user) => (
          <li key={user.id}>
            <Link href={`/admin/users/${user.id}`}>{user.name}</Link>
            {" — "}{user.email} — {user.role} — {user.bannedAt ? "Banned" : "Active"}
            {" — "}{user._count.reviews} reviews, {user._count.claimedPages} claimed pages
          </li>
        ))}
      </ul>
      <nav aria-label="Pagination">
        {currentPage > 1 && <Link href={`/admin/users?${previous}`}>Previous</Link>}
        {" "}
        {currentPage * pageSize < total && <Link href={`/admin/users?${next}`}>Next</Link>}
      </nav>
    </main>
  );
}
