import Link from "next/link";
import { Feedback } from "@/app/_components/Feedback";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { redirect } from "next/navigation";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ProfilePage({ searchParams }: Props) {
  const [session, params] = await Promise.all([getCurrentSession(), searchParams]);
  if (!session) {
    redirect("/login");
  }

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: session.userId },
    select: { name: true, email: true, emailVerifiedAt: true, role: true },
  });

  return (
    <main>
      <h1>Profile</h1>
      <Feedback params={params} />
      <p>Role: {user.role}</p>
      {user.role === "admin" && <p><Link href="/admin/users">Manage users</Link></p>}
      {user.role === "seller" && <p><Link href="/seller/dashboard">پنل فروشنده</Link></p>}
      {user.role !== "admin" && <p><Link href="/support">پشتیبانی</Link></p>}
      <p>Email status: {user.emailVerifiedAt ? "Verified" : "Unverified"}</p>
      {!user.emailVerifiedAt && <p><a href="/verify-email">Verify email</a></p>}
      <form method="post" action="/api/auth/profile">
        <h2>Update profile</h2>
        <label>
          Name
          <input name="name" required maxLength={255} defaultValue={user.name} />
        </label>
        <label>
          Email
          <input
            name="email"
            type="email"
            required
            defaultValue={user.email}
            autoComplete="email"
          />
        </label>
        <button type="submit">Save profile</button>
      </form>
      <form method="post" action="/api/auth/password">
        <h2>Change password</h2>
        <label>
          Current password
          <input
            name="current_password"
            type="password"
            required
            autoComplete="current-password"
          />
        </label>
        <label>
          New password
          <input
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
          />
        </label>
        <label>
          Confirm new password
          <input
            name="password_confirmation"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
          />
        </label>
        <button type="submit">Change password</button>
      </form>
      <p><a href="/profile/sessions">Manage sessions</a></p>
      <form method="post" action="/api/auth/profile/delete">
        <h2>Delete account</h2>
        <label>
          Confirm with password
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
          />
        </label>
        <button type="submit">Delete account</button>
      </form>
      <form method="post" action="/api/auth/logout">
        <button type="submit">Log out</button>
      </form>
    </main>
  );
}
