import { isSupportedPlatform } from "@/lib/platforms";
import {
  authError,
  formError,
  formResponse,
  readFormFields,
} from "@/lib/auth/http";
import { requireAdmin, requireSameOrigin } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";

type RouteContext = { params: Promise<{ claimId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const guard = await requireAdmin(request);
  if (!guard.ok) {
    return guard.response;
  }

  const { claimId: rawId } = await context.params;
  const claimId = Number(rawId);
  if (!Number.isSafeInteger(claimId) || claimId < 1) {
    return authError("Invalid claim ID", 400);
  }

  const fields = await readFormFields(request);
  const action = fields.action;
  const reason = fields.reason?.trim() ?? "";
  if (
    (action !== "approve" && action !== "reject" && action !== "revoke") ||
    reason.length > 1000 ||
    (action === "revoke" && !reason)
  ) {
    return formError(request, 422, "invalid_claim_action", "/admin/claims");
  }
  if (
    action === "approve" &&
    (fields.code_confirmed !== "1" || fields.source_confirmed !== "1")
  ) {
    return formError(
      request,
      422,
      "claim_verification_confirmation_required",
      "/admin/claims",
    );
  }

  const now = new Date();
  const result = await prisma.$transaction(async (transaction) => {
    const [locked] = await transaction.$queryRaw<{ id: number }[]>`
      SELECT "id" FROM "page_claims" WHERE "id" = ${claimId} FOR UPDATE
    `;
    if (!locked) {
      return "not_found";
    }

    const claim = await transaction.pageClaim.findUniqueOrThrow({
      where: { id: claimId },
    });

    if (action === "approve") {
      if (claim.status !== "pending") {
        return "invalid_status";
      }
      if (
        !claim.verificationCode ||
        claim.verificationCodeUsedAt ||
        !claim.verificationCodeExpiresAt ||
        claim.verificationCodeExpiresAt <= now
      ) {
        return "verification_expired";
      }
      if (!isSupportedPlatform(claim.platform)) {
        return "unsupported_platform";
      }

      const [page] = await transaction.$queryRaw<
        { id: number; claimed_by: number | null }[]
      >`
        SELECT "id", "claimed_by"
        FROM "pages"
        WHERE "platform"::text = ${claim.platform}
          AND "handle_key" = ${claim.handleKey}
        FOR UPDATE
      `;
      if (page && page.claimed_by !== null && page.claimed_by !== claim.userId) {
        return "page_already_claimed";
      }

      if (page) {
        await transaction.page.update({
          where: { id: page.id },
          data: { claimedBy: claim.userId, updatedAt: now },
        });
      } else {
        await transaction.page.create({
          data: {
            platform: claim.platform,
            handle: claim.handle,
            handleKey: claim.handleKey,
            claimedBy: claim.userId,
            createdAt: now,
            updatedAt: now,
          },
        });
      }

      await transaction.pageClaim.update({
        where: { id: claim.id },
        data: {
          status: "approved",
          verificationCode: null,
          verificationCodeExpiresAt: null,
          verificationCodeUsedAt: now,
          updatedAt: now,
        },
      });
      await transaction.adminAction.create({
        data: {
          adminId: guard.session.userId,
          action: "claim_approved",
          targetType: "page_claim",
          targetId: claim.id,
          reason: "Admin confirmed the code and its source on the claimed profile.",
          createdAt: now,
        },
      });
      return "approved";
    }

    if (action === "reject") {
      if (claim.status !== "pending") {
        return "invalid_status";
      }

      await transaction.pageClaim.update({
        where: { id: claim.id },
        data: {
          status: "rejected",
          verificationCode: null,
          verificationCodeExpiresAt: null,
          updatedAt: now,
        },
      });
      await transaction.adminAction.create({
        data: {
          adminId: guard.session.userId,
          action: "claim_rejected",
          targetType: "page_claim",
          targetId: claim.id,
          reason: reason || null,
          createdAt: now,
        },
      });
      return "rejected";
    }

    if (claim.status !== "approved") {
      return "invalid_status";
    }

    await transaction.page.updateMany({
      where: {
        platform: claim.platform,
        handleKey: claim.handleKey,
        claimedBy: claim.userId,
      },
      data: { claimedBy: null, updatedAt: now },
    });
    await transaction.pageClaim.update({
      where: { id: claim.id },
      data: {
        status: "revoked",
        verificationCode: null,
        verificationCodeExpiresAt: null,
        updatedAt: now,
      },
    });
    await transaction.adminAction.create({
      data: {
        adminId: guard.session.userId,
        action: "claim_revoked",
        targetType: "page_claim",
        targetId: claim.id,
        reason,
        createdAt: now,
      },
    });
    return "revoked";
  }, { timeout: 15_000 });

  if (result === "not_found") {
    return authError("Claim not found", 404);
  }
  if (result === "verification_expired") {
    return formError(
      request,
      409,
      "claim_verification_expired",
      "/admin/claims",
    );
  }
  if (result === "unsupported_platform") {
    return formError(
      request,
      409,
      "unsupported_claim_platform",
      "/admin/claims",
    );
  }
  if (result === "page_already_claimed") {
    return formError(
      request,
      409,
      "page_already_claimed",
      "/admin/claims",
    );
  }
  if (result === "invalid_status") {
    return formError(request, 409, "claim_status_conflict", "/admin/claims");
  }
  return formResponse(request, 200, `claim_${result}`, "/admin/claims");
}
