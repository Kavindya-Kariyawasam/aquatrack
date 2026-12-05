import { createHmac, randomInt } from "crypto";

export const RESET_CODE_LENGTH = 8;
export const RESET_CODE_MINUTES = 15;
export const RESET_CODE_MAX_ATTEMPTS = 5;
export const RESET_CODE_COOLDOWN_MS = 60_000;

export function generateResetCode(): string {
  return String(randomInt(0, 10 ** RESET_CODE_LENGTH)).padStart(
    RESET_CODE_LENGTH,
    "0",
  );
}

// Keyed with the server secret: a short code under a plain hash could be
// worked out by anyone who obtained a copy of the database.
export function hashResetCode(email: string, code: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not defined");
  }

  return createHmac("sha256", secret)
    .update(`password-reset:${email}:${code}`)
    .digest("hex");
}
