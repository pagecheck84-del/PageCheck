import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findAsset: vi.fn(),
  getPrivateProof: vi.fn(),
  requireFullSession: vi.fn(),
}));

vi.mock("@/lib/auth/guards", () => ({
  requireFullSession: mocks.requireFullSession,
}));

vi.mock("@/lib/auth/http", () => ({
  authError: (message: string, status: number) =>
    Response.json({ error: message }, { status }),
}));

vi.mock("@/lib/db", () => ({
  prisma: { proofAsset: { findUnique: mocks.findAsset } },
}));

vi.mock("@/lib/storage/proof", () => ({
  getPrivateProof: mocks.getPrivateProof,
  proofExtension: (mimeType: string) =>
    mimeType === "application/pdf" ? "pdf" : "png",
}));

import { GET } from "@/app/api/proofs/[proofId]/route";

const context = { params: Promise.resolve({ proofId: "7" }) };
const asset = {
  id: 7,
  uploadedById: 1,
  storageKey: "review-proofs/private.png",
  mimeType: "image/png",
  byteSize: 1,
};

function request(token = "unused") {
  return new Request("https://pagecheck.test/api/proofs/7", {
    headers: { cookie: `pagecheck_session=${token}` },
  });
}

describe("private proof route authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireFullSession.mockResolvedValue({
      ok: true,
      session: { userId: 1, user: { role: "buyer" } },
    });
    mocks.findAsset.mockResolvedValue(asset);
    mocks.getPrivateProof.mockImplementation(async () => ({
      statusCode: 200,
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array([0x41]));
          controller.close();
        },
      }),
    }));
  });

  it("denies guests and other buyers without reading private storage", async () => {
    mocks.requireFullSession.mockResolvedValueOnce({
      ok: false,
      response: Response.json({ error: "Authentication required" }, { status: 401 }),
    });
    const guestResponse = await GET(request(), context);
    expect(guestResponse.status).toBe(401);
    expect(mocks.findAsset).not.toHaveBeenCalled();

    mocks.requireFullSession.mockResolvedValue({
      ok: true,
      session: { userId: 2, user: { role: "buyer" } },
    });
    const otherBuyerResponse = await GET(request(), context);
    expect(otherBuyerResponse.status).toBe(404);
    expect(mocks.getPrivateProof).not.toHaveBeenCalled();
  });

  it("streams only to the uploader or an admin without exposing a Blob URL", async () => {
    const uploaderResponse = await GET(request(), context);
    expect(uploaderResponse.status).toBe(200);
    expect(uploaderResponse.headers.get("cache-control")).toBe("private, no-store");
    expect(uploaderResponse.headers.get("content-type")).toBe("image/png");
    expect(await uploaderResponse.text()).toBe("A");
    expect(mocks.getPrivateProof).toHaveBeenCalledWith(asset.storageKey);

    mocks.getPrivateProof.mockClear();
    mocks.requireFullSession.mockResolvedValue({
      ok: true,
      session: { userId: 99, user: { role: "admin" } },
    });
    const adminResponse = await GET(request(), context);
    expect(adminResponse.status).toBe(200);
    expect(mocks.getPrivateProof).toHaveBeenCalledOnce();
    expect(adminResponse.headers.get("location")).toBeNull();
  });

  it("returns a sanitized error when private storage is unavailable", async () => {
    mocks.getPrivateProof.mockRejectedValue(new Error("provider token leaked"));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await GET(request(), context);

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "Proof is temporarily unavailable",
    });
    expect(log.mock.calls.flat().join(" ")).not.toContain("provider token leaked");
  });
});
