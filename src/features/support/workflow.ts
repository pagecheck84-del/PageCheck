import {
  SupportTicketCategory,
  SupportTicketStatus,
  UserRole,
  type Prisma,
  type PrismaClient,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { isSupportedPlatform } from "@/lib/platforms";
import type { SupportedPlatform } from "@/lib/platforms";

const SUPPORT_TICKET_LIMIT = 5;
const SUPPORT_MESSAGE_LIMIT = 20;
const SUPPORT_RATE_WINDOW_MS = 60 * 60 * 1000;

export class SupportWorkflowError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
    this.name = "SupportWorkflowError";
  }
}

type SupportContext = {
  pageId?: number;
  reviewId?: number;
  claimId?: number;
};

async function lockUser(
  transaction: Prisma.TransactionClient,
  userId: number,
): Promise<{ id: number; role: string; banned_at: Date | null }> {
  const [user] = await transaction.$queryRaw<
    { id: number; role: string; banned_at: Date | null }[]
  >`
    SELECT "id", "role"::text AS "role", "banned_at"
    FROM "users"
    WHERE "id" = ${userId}
    FOR UPDATE
  `;
  if (!user) {
    throw new SupportWorkflowError("authentication_required", 401);
  }
  if (
    (user.role !== UserRole.buyer && user.role !== UserRole.seller) ||
    user.banned_at !== null
  ) {
    throw new SupportWorkflowError("forbidden", 403);
  }
  return user;
}

export async function createSupportTicket({
  userId,
  subject,
  category,
  body,
  context,
  client = prisma,
  now = new Date(),
}: {
  userId: number;
  subject: string;
  category: SupportTicketCategory;
  body: string;
  context: SupportContext;
  client?: PrismaClient;
  now?: Date;
}): Promise<number> {
  return client.$transaction(async (transaction) => {
    await lockUser(transaction, userId);
    const cutoff = new Date(now.getTime() - SUPPORT_RATE_WINDOW_MS);
    const [tickets, messages] = await Promise.all([
      transaction.supportTicket.count({
        where: { userId, createdAt: { gte: cutoff } },
      }),
      transaction.supportMessage.count({
        where: {
          senderId: userId,
          isAdmin: false,
          createdAt: { gte: cutoff },
        },
      }),
    ]);
    if (tickets >= SUPPORT_TICKET_LIMIT) {
      throw new SupportWorkflowError("support_ticket_rate_limit", 429);
    }
    if (messages >= SUPPORT_MESSAGE_LIMIT) {
      throw new SupportWorkflowError("support_message_rate_limit", 429);
    }

    let pageId = context.pageId;
    let reviewPageId: number | null = null;
    if (context.reviewId !== undefined) {
      const review = await transaction.review.findUnique({
        where: { id: context.reviewId },
        select: { id: true, userId: true, pageId: true },
      });
      if (!review || review.userId !== userId) {
        throw new SupportWorkflowError("invalid_support_context", 422);
      }
      reviewPageId = review.pageId;
      if (pageId !== undefined && pageId !== review.pageId) {
        throw new SupportWorkflowError("invalid_support_context", 422);
      }
      pageId ??= review.pageId;
    }

    let claimHandle: {
      platform: SupportedPlatform;
      handleKey: string;
    } | null = null;
    if (context.claimId !== undefined) {
      const claim = await transaction.pageClaim.findUnique({
        where: { id: context.claimId },
        select: { id: true, userId: true, platform: true, handleKey: true },
      });
      if (
        !claim ||
        claim.userId !== userId ||
        !isSupportedPlatform(claim.platform)
      ) {
        throw new SupportWorkflowError("invalid_support_context", 422);
      }
      claimHandle = { platform: claim.platform, handleKey: claim.handleKey };
    }

    if (pageId !== undefined) {
      const page = await transaction.page.findUnique({
        where: { id: pageId },
        select: { id: true, platform: true, handleKey: true },
      });
      if (!page || !isSupportedPlatform(page.platform)) {
        throw new SupportWorkflowError("invalid_support_context", 422);
      }
      if (
        claimHandle &&
        (page.platform !== claimHandle.platform ||
          page.handleKey !== claimHandle.handleKey)
      ) {
        throw new SupportWorkflowError("invalid_support_context", 422);
      }
    } else if (claimHandle) {
      const claimPage = await transaction.page.findFirst({
        where: {
          platform: claimHandle.platform,
          handleKey: claimHandle.handleKey,
        },
        select: { id: true },
      });
      pageId = claimPage?.id;
    }

    if (
      reviewPageId !== null &&
      claimHandle &&
      pageId !== reviewPageId
    ) {
      throw new SupportWorkflowError("invalid_support_context", 422);
    }

    const ticket = await transaction.supportTicket.create({
      data: {
        userId,
        subject,
        category,
        status: SupportTicketStatus.open,
        pageId,
        reviewId: context.reviewId,
        claimId: context.claimId,
        lastMessageAt: now,
        createdAt: now,
        updatedAt: now,
      },
      select: { id: true },
    });
    await transaction.supportMessage.create({
      data: {
        ticketId: ticket.id,
        senderId: userId,
        body,
        isAdmin: false,
        createdAt: now,
        updatedAt: now,
      },
    });
    return ticket.id;
  }, { timeout: 15_000 });
}

export async function sendSupportMessage({
  ticketId,
  senderId,
  isAdmin,
  body,
  client = prisma,
  now = new Date(),
}: {
  ticketId: number;
  senderId: number;
  isAdmin: boolean;
  body: string;
  client?: PrismaClient;
  now?: Date;
}): Promise<void> {
  await client.$transaction(async (transaction) => {
    if (isAdmin) {
      const [admin] = await transaction.$queryRaw<
        { id: number; role: string; banned_at: Date | null }[]
      >`
        SELECT "id", "role"::text AS "role", "banned_at"
        FROM "users"
        WHERE "id" = ${senderId}
        FOR UPDATE
      `;
      if (!admin || admin.role !== UserRole.admin || admin.banned_at !== null) {
        throw new SupportWorkflowError("forbidden", 403);
      }
    } else {
      await lockUser(transaction, senderId);
    }

    const [lockedTicket] = await transaction.$queryRaw<
      { id: number; user_id: number; status: string }[]
    >`
      SELECT "id", "user_id", "status"::text AS "status"
      FROM "support_tickets"
      WHERE "id" = ${ticketId}
      FOR UPDATE
    `;
    if (!lockedTicket || (!isAdmin && lockedTicket.user_id !== senderId)) {
      throw new SupportWorkflowError("support_ticket_not_found", 404);
    }

    const cutoff = new Date(now.getTime() - SUPPORT_RATE_WINDOW_MS);
    const recentMessages = await transaction.supportMessage.count({
      where: {
        senderId,
        isAdmin,
        createdAt: { gte: cutoff },
      },
    });
    if (recentMessages >= SUPPORT_MESSAGE_LIMIT) {
      throw new SupportWorkflowError("support_message_rate_limit", 429);
    }

    await transaction.supportMessage.create({
      data: {
        ticketId,
        senderId,
        body,
        isAdmin,
        createdAt: now,
        updatedAt: now,
      },
    });
    await transaction.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: isAdmin
          ? SupportTicketStatus.answered
          : SupportTicketStatus.open,
        lastMessageAt: now,
        updatedAt: now,
      },
    });
  }, { timeout: 15_000 });
}

export async function changeSupportTicketStatus({
  ticketId,
  adminId,
  action,
  client = prisma,
  now = new Date(),
}: {
  ticketId: number;
  adminId: number;
  action: "close" | "reopen";
  client?: PrismaClient;
  now?: Date;
}): Promise<void> {
  await client.$transaction(async (transaction) => {
    const [admin] = await transaction.$queryRaw<
      { id: number; role: string; banned_at: Date | null }[]
    >`
      SELECT "id", "role"::text AS "role", "banned_at"
      FROM "users"
      WHERE "id" = ${adminId}
      FOR UPDATE
    `;
    if (!admin || admin.role !== UserRole.admin || admin.banned_at !== null) {
      throw new SupportWorkflowError("forbidden", 403);
    }

    const [ticket] = await transaction.$queryRaw<
      { id: number; status: string }[]
    >`
      SELECT "id", "status"::text AS "status"
      FROM "support_tickets"
      WHERE "id" = ${ticketId}
      FOR UPDATE
    `;
    if (!ticket) {
      throw new SupportWorkflowError("support_ticket_not_found", 404);
    }
    if (
      (action === "close" && ticket.status === SupportTicketStatus.closed) ||
      (action === "reopen" && ticket.status !== SupportTicketStatus.closed)
    ) {
      throw new SupportWorkflowError("support_ticket_status_conflict", 409);
    }

    const status =
      action === "close"
        ? SupportTicketStatus.closed
        : SupportTicketStatus.open;
    await transaction.supportTicket.update({
      where: { id: ticketId },
      data: { status, updatedAt: now },
    });
    await transaction.adminAction.create({
      data: {
        adminId,
        action: action === "close"
          ? "support_ticket_closed"
          : "support_ticket_reopened",
        targetType: "support_ticket",
        targetId: ticketId,
        createdAt: now,
      },
    });
  }, { timeout: 15_000 });
}

export async function markUserMessagesRead(
  ticketId: number,
  client: PrismaClient = prisma,
): Promise<void> {
  await client.supportMessage.updateMany({
    where: { ticketId, isAdmin: false, readAt: null },
    data: { readAt: new Date() },
  });
}
