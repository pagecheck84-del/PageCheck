import {
  clearSessionCookie,
  formError,
  formResponse,
  readFormFields,
} from "@/lib/auth/http";
import { requireFullSession, requireSameOrigin } from "@/lib/auth/guards";
import { verifyPassword } from "@/lib/auth/crypto";
import { deleteUserAccount } from "@/lib/auth/user-actions";
import { prisma } from "@/lib/db";

export async function POST(request: Request) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const guard = await requireFullSession(request);
  if (!guard.ok) {
    return guard.response;
  }

  const fields = await readFormFields(request);
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: guard.session.userId },
    select: { password: true },
  });

  if (!(await verifyPassword(fields.password ?? "", user.password))) {
    return formError(request, 400, "current_password_incorrect", "/profile");
  }

  await deleteUserAccount(guard.session.userId);

  return clearSessionCookie(formResponse(request, 200, "account_deleted", "/"));
}
