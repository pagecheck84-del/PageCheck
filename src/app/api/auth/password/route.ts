import {
  formError,
  formResponse,
  readFormFields,
} from "@/lib/auth/http";
import { requireFullSession, requireSameOrigin } from "@/lib/auth/guards";
import { verifyPassword } from "@/lib/auth/crypto";
import { changeUserPassword } from "@/lib/auth/user-actions";
import { validatePasswordPair } from "@/lib/auth/validation";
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
  const currentPassword = fields.current_password ?? "";
  const newPassword = fields.password ?? "";
  const confirmation = fields.password_confirmation ?? "";
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: guard.session.userId },
    select: { password: true },
  });

  if (!(await verifyPassword(currentPassword, user.password))) {
    return formError(request, 400, "current_password_incorrect", "/profile");
  }

  if (!validatePasswordPair(newPassword, confirmation)) {
    return formError(request, 400, "invalid_password", "/profile");
  }

  await changeUserPassword(
    guard.session.userId,
    guard.session.id,
    newPassword,
  );

  return formResponse(request, 200, "password_updated", "/profile");
}
