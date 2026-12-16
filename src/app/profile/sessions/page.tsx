import { Feedback } from "@/app/_components/Feedback";
import { getCurrentSession, listActiveSessions } from "@/lib/auth/session";
import { redirect } from "next/navigation";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SessionsPage({ searchParams }: Props) {
  const [session, params] = await Promise.all([getCurrentSession(), searchParams]);
  if (!session) {
    redirect("/login");
  }

  const sessions = await listActiveSessions(session.userId, session.id);

  return (
    <main>
      <h1>Active sessions</h1>
      <Feedback params={params} />
      <section>
        <h2>This session</h2>
        <p>Current browser; created {session.createdAt.toISOString()}</p>
      </section>
      {sessions.length === 0 ? (
        <p>No other active sessions.</p>
      ) : (
        <ul>
          {sessions.map((activeSession) => (
            <li key={activeSession.id}>
              <p>{activeSession.userAgent ?? "Unknown device"}</p>
              <p>{activeSession.ipAddress ?? "Unknown IP"}</p>
              <p>Last active {activeSession.lastActivityAt.toISOString()}</p>
              <form
                method="post"
                action={`/api/auth/sessions/${encodeURIComponent(activeSession.id)}/revoke`}
              >
                <button type="submit">Revoke session</button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <p><a href="/profile">Back to profile</a></p>
    </main>
  );
}
