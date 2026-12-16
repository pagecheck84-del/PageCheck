import { compare, hash } from "bcryptjs";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const bcryptHashPattern = /^\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}$/;
const sha256HashPattern = /^[a-f0-9]{64}$/;

export function createOpaqueToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashOpaqueToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function equalSha256Hashes(left: string, right: string): boolean {
  if (!sha256HashPattern.test(left) || !sha256HashPattern.test(right)) {
    return false;
  }

  return timingSafeEqual(Buffer.from(left, "hex"), Buffer.from(right, "hex"));
}

export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  if (!bcryptHashPattern.test(storedHash)) {
    return false;
  }

  const compatibleHash = storedHash.startsWith("$2y$")
    ? `$2b$${storedHash.slice(4)}`
    : storedHash;

  return compare(password, compatibleHash);
}

export async function hashPassword(password: string): Promise<string> {
  return hash(password, 12);
}
