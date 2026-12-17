import { beforeEach, describe, expect, it, vi } from "vitest";

const blob = vi.hoisted(() => ({
  del: vi.fn(),
  get: vi.fn(),
  put: vi.fn(),
}));

vi.mock("@vercel/blob", () => ({
  del: blob.del,
  get: blob.get,
  put: blob.put,
}));

import {
  detectProofMimeType,
  getPrivateProof,
  MAX_PROOF_REQUEST_BYTES,
  MAX_PROOF_SIZE_BYTES,
  ProofRequestTooLargeError,
  ProofUploadError,
  readBoundedMultipartFormData,
  uploadProof,
} from "@/lib/storage/proof";

const png = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44,
  0xae, 0x42, 0x60, 0x82,
]);

describe("private proof storage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    blob.put.mockResolvedValue({ pathname: "review-proofs/test.png" });
    blob.get.mockResolvedValue({ statusCode: 200, stream: new ReadableStream() });
    blob.del.mockResolvedValue(undefined);
  });

  it("detects allowed formats from bytes rather than the client MIME type", () => {
    expect(detectProofMimeType(png)).toBe("image/png");
    expect(
      detectProofMimeType(
        new TextEncoder().encode("%PDF-1.7\ncontent\n%%EOF"),
      ),
    ).toBe("application/pdf");
    expect(detectProofMimeType(new TextEncoder().encode("not a proof"))).toBeNull();
  });

  it("uploads a content-verified image privately with a server-selected MIME type", async () => {
    const file = new File([png], "receipt.bin", { type: "text/plain" });
    const metadata = await uploadProof(file);

    expect(metadata.mimeType).toBe("image/png");
    expect(metadata.byteSize).toBe(png.byteLength);
    expect(metadata.sha256).toMatch(/^[a-f0-9]{64}$/u);
    expect(metadata.width).toBe(1);
    expect(metadata.height).toBe(1);
    expect(blob.put).toHaveBeenCalledWith(
      expect.stringMatching(/^review-proofs\/.+\.png$/u),
      file,
      expect.objectContaining({ access: "private", contentType: "image/png" }),
    );
  });

  it("uses private Blob access for stored proofs", async () => {
    await getPrivateProof("review-proofs/private.png");

    expect(blob.get).toHaveBeenCalledWith(
      "review-proofs/private.png",
      { access: "private" },
    );
  });

  it("rejects oversized or spoofed files before storage is called", async () => {
    const tooLarge = new File(
      [new Uint8Array(MAX_PROOF_SIZE_BYTES + 1)],
      "large.png",
      { type: "image/png" },
    );
    const oversizedFailure = await uploadProof(tooLarge).catch(
      (error: unknown) => error,
    );
    expect(oversizedFailure).toBeInstanceOf(ProofUploadError);
    expect(oversizedFailure).toMatchObject({ code: "proof_too_large" });

    const spoofed = new File(["not an image"], "fake.png", {
      type: "image/png",
    });
    await expect(uploadProof(spoofed)).rejects.toMatchObject({
      code: "invalid_proof_type",
    });
    expect(blob.put).not.toHaveBeenCalled();
  });

  it("rejects multipart requests over the Vercel body limit before parsing", async () => {
    const request = new Request("https://pagecheck.test/upload", {
      method: "POST",
      headers: {
        "content-type": "multipart/form-data; boundary=phase7",
        "content-length": String(MAX_PROOF_REQUEST_BYTES + 1),
      },
      body: "",
    });

    await expect(readBoundedMultipartFormData(request)).rejects.toBeInstanceOf(
      ProofRequestTooLargeError,
    );
  });
});
