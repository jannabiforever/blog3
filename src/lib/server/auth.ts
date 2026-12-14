import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Owner-only credential check for the publishing API.
 *
 * There are no accounts: the site holds one secret (`BLOG_PUBLISH_TOKEN`) and
 * a request is allowed only if it presents that exact token as
 * `Authorization: Bearer <token>`. Both sides are hashed first so the
 * comparison is constant-time regardless of length.
 */

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Minimum length for the configured secret; shorter ones are refused outright. */
export const MIN_TOKEN_LENGTH = 32;

export type AuthResult = "ok" | "unauthorized" | "not-configured";

/** Compare a presented token (e.g. typed into the editor's sign-in form) with the secret. */
export function checkToken(
  given: string | null | undefined,
  expected: string | undefined,
): AuthResult {
  if (!expected || expected.length < MIN_TOKEN_LENGTH) return "not-configured";
  if (!given) return "unauthorized";
  return timingSafeEqual(digest(given), digest(expected)) ? "ok" : "unauthorized";
}

/** Check an `Authorization: Bearer <token>` header (the HTTP API / CLI). */
export function checkBearer(
  authorization: string | null,
  expected: string | undefined,
): AuthResult {
  const match = authorization?.match(/^Bearer\s+(\S+)\s*$/i);
  return checkToken(match?.[1], expected);
}
