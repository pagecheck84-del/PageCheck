import { Prisma } from "@prisma/client";
import { normalizeSellerHandle } from "@/lib/auth/handles";
import { requireAdmin, requireSameOrigin } from "@/lib/auth/guards";
import { authError, formError, formResponse, readFormFields } from "@/lib/auth/http";
import { prisma } from "@/lib/db";
import { isSupportedPlatform } from "@/lib/platforms";

type RouteContext = { params: Promise<{ pageId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }
  const guard = await requireAdmin(request);
  if (!guard.ok) {
    return guard.response;
  }

  const { pageId: rawId } = await context.params;
  const pageId = Number(rawId);
  if (!Number.isSafeInteger(pageId) || pageId < 1) {
    return authError("Invalid page ID", 400);
  }
  const handle = (await readFormFields(request)).handle?.trim() ?? "";
  if (!handle || handle.length > 255) {
    return formError(request, 422, "invalid_handle", "/admin/pages");
  }

  const page = await prisma.page.findUnique({
    where: { id: pageId },
    select: { id: true, platform: true },
  });
  if (!page || !isSupportedPlatform(page.platform)) {
    return authError("Page not found", 404);
  }
  const normalized = normalizeSellerHandle(handle, page.platform);
  if (!normalized.ok) {
    return formError(request, 422, normalized.error, "/admin/pages");
  }

  try {
    await prisma.$transaction(async (transaction) => {
      const [lockedPage] = await transaction.$queryRaw<
        { id: number; platform: string; handle: string; handle_key: string }[]
      >`
        SELECT "id", "platform"::text AS "platform", "handle", "handle_key"
        FROM "pages"
        WHERE "id" = ${pageId}
        FOR UPDATE
      `;
      if (!lockedPage || !isSupportedPlatform(lockedPage.platform)) {
        throw new Error("Page not found during handle update");
      }

      await transaction.page.update({
        where: { id: pageId },
        data: {
          handle: normalized.handle,
          handleKey: normalized.handleKey,
          updatedAt: new Date(),
        },
      });
      await transaction.pageClaim.updateMany({
        where: {
          platform: page.platform,
          handleKey: lockedPage.handle_key,
        },
        data: {
          handle: normalized.handle,
          handleKey: normalized.handleKey,
          updatedAt: new Date(),
        },
      });
      await transaction.adminAction.create({
        data: {
          adminId: guard.session.userId,
          action: "page_handle_updated",
          targetType: "page",
          targetId: pageId,
          reason: `${lockedPage.handle} -> ${normalized.handle}`,
        },
      });
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return formError(request, 409, "handle_unavailable", "/admin/pages");
    }
    throw error;
  }

  return formResponse(request, 200, "page_handle_updated", "/admin/pages");
}
