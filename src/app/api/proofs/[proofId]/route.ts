import { authError } from "@/lib/auth/http";
import { requireFullSession } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { getPrivateProof, proofExtension } from "@/lib/storage/proof";

type RouteContext = { params: Promise<{ proofId: string }> };

export async function GET(request: Request, context: RouteContext) {
  const guard = await requireFullSession(request);
  if (!guard.ok) {
    return guard.response;
  }

  const { proofId: rawId } = await context.params;
  const proofId = Number(rawId);
  if (!Number.isSafeInteger(proofId) || proofId < 1) {
    return authError("Proof not found", 404);
  }

  const asset = await prisma.proofAsset.findUnique({
    where: { id: proofId },
    select: {
      id: true,
      uploadedById: true,
      storageKey: true,
      mimeType: true,
      byteSize: true,
    },
  });
  if (
    !asset ||
    (guard.session.user.role !== "admin" &&
      guard.session.userId !== asset.uploadedById)
  ) {
    return authError("Proof not found", 404);
  }

  let blob;
  try {
    blob = await getPrivateProof(asset.storageKey);
  } catch {
    console.error("Private proof storage read failed");
    return authError("Proof is temporarily unavailable", 503);
  }
  if (blob?.statusCode !== 200 || !blob.stream) {
    return authError("Proof not found", 404);
  }

  return new Response(blob.stream, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `inline; filename="proof-${asset.id}.${proofExtension(asset.mimeType)}"`,
      "Content-Length": String(asset.byteSize),
      "Content-Security-Policy": "sandbox; default-src 'none';",
      "Content-Type": asset.mimeType,
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
