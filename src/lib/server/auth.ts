import { createHash, timingSafeEqual } from "node:crypto";

// Hash both sides: `timingSafeEqual` throws on buffers of different lengths.
const digest = (value: string) => createHash("sha256").update(value).digest();

export const MIN_TOKEN_LENGTH = 32;

export type AuthResult = "ok" | "unauthorized" | "not-configured";

export function checkToken(
  given: string | null | undefined,
  expected: string | undefined,
): AuthResult {
  if (!expected || expected.length < MIN_TOKEN_LENGTH) return "not-configured";
  if (!given) return "unauthorized";
  return timingSafeEqual(digest(given), digest(expected)) ? "ok" : "unauthorized";
}

export function checkBearer(
  authorization: string | null,
  expected: string | undefined,
): AuthResult {
  const match = authorization?.match(/^Bearer\s+(\S+)\s*$/i);
  return checkToken(match?.[1], expected);
}
