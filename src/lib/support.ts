import type { PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";

export async function markAdminMessagesRead(
  ticketId: number,
  isRestricted: boolean,
  client: PrismaClient = prisma,
): Promise<void> {
  if (isRestricted) {
    return;
  }

  await client.supportMessage.updateMany({
    where: { ticketId, isAdmin: true, readAt: null },
    data: { readAt: new Date() },
  });
}
