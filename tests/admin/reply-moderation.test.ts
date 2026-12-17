import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  adminActionCreate: vi.fn(),
  queryRaw: vi.fn(),
  requireAdmin: vi.fn(),
  requireSameOrigin: vi.fn(),
  reviewReplyUpdate: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@/lib/auth/guards", () => ({
  requireAdmin: mocks.requireAdmin,
  requireSameOrigin: mocks.requireSameOrigin,
}));

vi.mock("@/lib/db", () => ({
  prisma: { $transaction: mocks.transaction },
}));

import { POST } from "@/app/api/admin/replies/[replyId]/moderate/route";

const tx = {
  $queryRaw: mocks.queryRaw,
  adminAction: { create: mocks.adminActionCreate },
  reviewReply: { update: mocks.reviewReplyUpdate },
};

function request(action: string) {
  return new Request("https://pagecheck.test/api/admin/replies/7/moderate", {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ action, reason: `Phase 7 ${action} reason` }),
  });
}

describe("admin seller-reply moderation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireSameOrigin.mockReturnValue(null);
    mocks.requireAdmin.mockResolvedValue({
      ok: true,
      session: { userId: 99 },
    });
    mocks.queryRaw.mockResolvedValue([{ id: 7, status: "published" }]);
    mocks.reviewReplyUpdate.mockResolvedValue({});
    mocks.adminActionCreate.mockResolvedValue({});
    mocks.transaction.mockImplementation(
      async (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
    );
  });

  it("hides and restores replies with a matching audit action", async () => {
    const hidden = await POST(request("hide"), {
      params: Promise.resolve({ replyId: "7" }),
    });
    expect(hidden.status).toBe(200);
    expect(await hidden.json()).toEqual({ message: "reply_hidden" });
    expect(mocks.reviewReplyUpdate).toHaveBeenLastCalledWith({
      where: { id: 7 },
      data: expect.objectContaining({
        status: "hidden",
        hiddenReason: "Phase 7 hide reason",
      }),
    });
    expect(mocks.adminActionCreate).toHaveBeenLastCalledWith({
      data: expect.objectContaining({
        adminId: 99,
        action: "reply_hidden",
        targetType: "review_reply",
        targetId: 7,
        reason: "Phase 7 hide reason",
      }),
    });

    mocks.queryRaw.mockResolvedValueOnce([{ id: 7, status: "hidden" }]);
    const restored = await POST(request("restore"), {
      params: Promise.resolve({ replyId: "7" }),
    });
    expect(restored.status).toBe(200);
    expect(await restored.json()).toEqual({ message: "reply_restored" });
    expect(mocks.reviewReplyUpdate).toHaveBeenLastCalledWith({
      where: { id: 7 },
      data: expect.objectContaining({ status: "published", hiddenReason: null }),
    });
    expect(mocks.adminActionCreate).toHaveBeenLastCalledWith({
      data: expect.objectContaining({
        adminId: 99,
        action: "reply_restored",
        targetType: "review_reply",
        targetId: 7,
        reason: "Phase 7 restore reason",
      }),
    });
  });

  it("does not mutate or audit when restoring a visible reply", async () => {
    const response = await POST(request("restore"), {
      params: Promise.resolve({ replyId: "7" }),
    });

    expect(response.status).toBe(409);
    expect(mocks.reviewReplyUpdate).not.toHaveBeenCalled();
    expect(mocks.adminActionCreate).not.toHaveBeenCalled();
  });
});
