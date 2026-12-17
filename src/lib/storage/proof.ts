import { createHash, randomUUID } from "node:crypto";
import { del, get, put } from "@vercel/blob";
import { imageSize } from "image-size";

export const MAX_PROOF_SIZE_BYTES = 4 * 1024 * 1024;
export const MAX_PROOF_REQUEST_BYTES = 4.5 * 1024 * 1024;

export type ProofMetadata = {
  storageKey: string;
  mimeType: string;
  byteSize: number;
  sha256: string;
  width: number | null;
  height: number | null;
};

const proofTypes = {
  "image/jpeg": { extension: "jpg" },
  "image/png": { extension: "png" },
  "image/webp": { extension: "webp" },
  "application/pdf": { extension: "pdf" },
} as const;

export class ProofUploadError extends Error {
  constructor(
    readonly code: "proof_too_large" | "invalid_proof_type" | "invalid_proof",
  ) {
    super(code);
    this.name = "ProofUploadError";
  }
}

export class ProofRequestTooLargeError extends Error {
  constructor() {
    super("proof_request_too_large");
    this.name = "ProofRequestTooLargeError";
  }
}

export function detectProofMimeType(bytes: Uint8Array): keyof typeof proofTypes | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  if (
    bytes.length >= 10 &&
    new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-" &&
    new TextDecoder().decode(bytes.slice(-1024)).includes("%%EOF")
  ) {
    return "application/pdf";
  }
  return null;
}

export async function uploadProof(file: File): Promise<ProofMetadata> {
  if (file.size > MAX_PROOF_SIZE_BYTES) {
    throw new ProofUploadError("proof_too_large");
  }
  if (file.size === 0) {
    throw new ProofUploadError("invalid_proof");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = detectProofMimeType(bytes);
  if (!mimeType) {
    throw new ProofUploadError("invalid_proof_type");
  }

  let width: number | null = null;
  let height: number | null = null;
  if (mimeType.startsWith("image/")) {
    try {
      const dimensions = imageSize(bytes);
      if (!dimensions.width || !dimensions.height) {
        throw new Error("Image dimensions are missing");
      }
      width = dimensions.width;
      height = dimensions.height;
    } catch {
      throw new ProofUploadError("invalid_proof");
    }
  }

  const storageKey = `review-proofs/${randomUUID()}.${proofTypes[mimeType].extension}`;
  await put(storageKey, file, {
    access: "private",
    addRandomSuffix: false,
    contentType: mimeType,
  });

  return {
    storageKey,
    mimeType,
    byteSize: bytes.byteLength,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    width,
    height,
  };
}

export async function deleteProof(storageKey: string): Promise<void> {
  await del(storageKey);
}

export async function getPrivateProof(storageKey: string) {
  return get(storageKey, { access: "private" });
}

export function proofExtension(mimeType: string): string {
  switch (mimeType) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "application/pdf":
      return "pdf";
    default:
      return "bin";
  }
}

export async function readBoundedMultipartFormData(
  request: Request,
): Promise<FormData> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data;")) {
    throw new TypeError("Expected multipart form data");
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_PROOF_REQUEST_BYTES) {
    throw new ProofRequestTooLargeError();
  }

  const reader = request.body?.getReader();
  if (!reader) {
    throw new TypeError("Missing request body");
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    totalBytes += value.byteLength;
    if (totalBytes > MAX_PROOF_REQUEST_BYTES) {
      await reader.cancel();
      throw new ProofRequestTooLargeError();
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new Response(bytes, {
    headers: { "content-type": contentType },
  }).formData();
}
