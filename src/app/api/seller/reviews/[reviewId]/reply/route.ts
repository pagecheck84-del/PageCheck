import { authError, formError, formResponse, readFormFields } from "@/lib/auth/http";
import { requireRole, requireSameOrigin } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";

type RouteContext = { params: Promise<{ reviewId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const csrfResponse = requireSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const guard = await requireRole(request, ["seller"]);
  if (!guard.ok) {
    return guard.response;
  }

  const { reviewId: rawId } = await context.params;
  const reviewId = Number(rawId);
  if (!Number.isSafeInteger(reviewId) || reviewId < 1) {
    return authError("Invalid review ID", 400);
  }

  const fields = await readFormFields(request);
  const body = fields.body?.trim() ?? "";
  if (!body || body.length > 2000) {
    return formError(request, 422, "invalid_reply", "/seller/dashboard");
  }

  const now = new Date();
  const result = await prisma.$transaction(async (transaction) => {
    const [user] = await transaction.$queryRaw<
      { id: number; role: string; banned_at: Date | null }[]
    >`
      SELECT "id", "role"::text AS "role", "banned_at"
      FROM "users"
      WHERE "id" = ${guard.session.userId}
      FOR UPDATE
    `;
    if (!user || user.role !== "seller" || user.banned_at !== null) {
      return "forbidden";
    }

    const [review] = await transaction.$queryRaw<
      { id: number; status: string; claimed_by: number | null }[]
    >`
      SELECT r."id", r."status"::text AS "status", p."claimed_by"
      FROM "reviews" r
      JOIN "pages" p ON p."id" = r."page_id"
      WHERE r."id" = ${reviewId}
      FOR UPDATE OF r, p
    `;
    if (!review || review.claimed_by !== user.id) {
      return "not_found";
    }
    if (review.status !== "published") {
      return "review_not_published";
    }

    const existing = await transaction.reviewReply.findUnique({
      where: { reviewId },
      select: { id: true },
    });
    if (existing) {
      return "already_replied";
    }

    await transaction.reviewReply.create({
      data: {
        reviewId,
        userId: user.id,
        body,
        createdAt: now,
        updatedAt: now,
      },
    });
    return "created";
  }, { timeout: 15_000 });

  if (result === "forbidden") {
    return authError("Forbidden", 403);
  }
  if (result === "not_found") {
    return authError("Review not found", 404);
  }
  if (result === "review_not_published") {
    return formError(
      request,
      409,
      "review_not_published",
      "/seller/dashboard",
    );
  }
  if (result === "already_replied") {
    return formError(
      request,
      409,
      "reply_already_exists",
      "/seller/dashboard",
    );
  }
  return formResponse(request, 201, "reply_created", "/seller/dashboard");
}
