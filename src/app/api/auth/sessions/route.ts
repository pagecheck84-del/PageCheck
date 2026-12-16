import { requireFullSession } from "@/lib/auth/guards";
import { listActiveSessions } from "@/lib/auth/session";

export async function GET(request: Request) {
  const guard = await requireFullSession(request);
  if (!guard.ok) {
    return guard.response;
  }

  const sessions = await listActiveSessions(
    guard.session.userId,
    guard.session.id,
  );
  return Response.json({ sessions });
}
