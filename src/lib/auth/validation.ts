export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  return (
    normalized.length <= 255 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)
  );
}

export function validatePasswordPair(
  password: string,
  confirmation: string,
): boolean {
  return (
    password.length >= 8 &&
    Buffer.byteLength(password, "utf8") <= 72 &&
    password === confirmation
  );
}

export function validateDisplayName(name: string): boolean {
  return name.trim().length > 0 && name.length <= 255;
}
