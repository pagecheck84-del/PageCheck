import { clearSessionCookie, formResponse } from "@/lib/auth/http";
import { requireSameOrigin } from "@/lib/auth/guards";
import { getRequestSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export async function POST(request: Request) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const session = await getRequestSession(request);
  if (session) {
    await prisma.authSession.deleteMany({ where: { id: session.id } });
  }

  return clearSessionCookie(formResponse(request, 200, "logged_out", "/"));
}
