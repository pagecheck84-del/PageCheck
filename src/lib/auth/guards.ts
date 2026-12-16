import type { AuthContext } from "@/lib/auth/session";
import { getRequestSession } from "@/lib/auth/session";
import { authError } from "@/lib/auth/http";
import { isSameOriginRequest } from "@/lib/auth/csrf";
import type { UserRole } from "@prisma/client";

export type GuardResult =
  | { ok: true; session: AuthContext }
  | { ok: false; response: Response };

export function requireSameOrigin(request: Request): Response | null {
  return isSameOriginRequest(request)
    ? null
    : authError("Invalid request origin", 403);
}

export async function requireFullSession(
  request: Request,
): Promise<GuardResult> {
  const session = await getRequestSession(request);

  if (!session) {
    return {
      ok: false,
      response: authError("Authentication required", 401),
    };
  }

  if (session.isRestricted) {
    return { ok: false, response: authError("Forbidden", 403) };
  }

  return { ok: true, session };
}

export async function requireRole(
  request: Request,
  roles: UserRole[],
): Promise<GuardResult> {
  const result = await requireFullSession(request);
  if (!result.ok) {
    return result;
  }

  if (!roles.includes(result.session.user.role)) {
    return { ok: false, response: authError("Forbidden", 403) };
  }

  return result;
}

export async function requireAdmin(request: Request): Promise<GuardResult> {
  return requireRole(request, ["admin"]);
}
