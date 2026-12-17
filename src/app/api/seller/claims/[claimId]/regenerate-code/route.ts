import { authError, formError, formResponse } from "@/lib/auth/http";
import { requireRole, requireSameOrigin } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { createClaimVerification } from "@/features/claims/code";

type RouteContext = { params: Promise<{ claimId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const guard = await requireRole(request, ["seller"]);
  if (!guard.ok) {
    return guard.response;
  }

  const { claimId: rawId } = await context.params;
  const claimId = Number(rawId);
  if (!Number.isSafeInteger(claimId) || claimId < 1) {
    return authError("Invalid claim ID", 400);
  }

  const now = new Date();
  const verification = createClaimVerification(now);
  const result = await prisma.$transaction(async (transaction) => {
    const [locked] = await transaction.$queryRaw<{ id: number }[]>`
      SELECT "id" FROM "page_claims" WHERE "id" = ${claimId} FOR UPDATE
    `;
    if (!locked) {
      return "not_found";
    }

    const claim = await transaction.pageClaim.findUniqueOrThrow({
      where: { id: claimId },
      select: { id: true, userId: true, status: true },
    });
    if (claim.userId !== guard.session.userId) {
      return "not_found";
    }
    if (claim.status !== "pending") {
      return "not_pending";
    }

    await transaction.pageClaim.update({
      where: { id: claim.id },
      data: {
        verificationCode: verification.code,
        verificationCodeExpiresAt: verification.expiresAt,
        verificationCodeUsedAt: null,
        updatedAt: now,
      },
    });

    return "regenerated";
  });

  if (result === "not_found") {
    return authError("Claim not found", 404);
  }
  if (result === "not_pending") {
    return formError(request, 409, "claim_not_pending", "/seller/dashboard");
  }
  return formResponse(
    request,
    200,
    "claim_code_regenerated",
    "/seller/dashboard",
  );
}
