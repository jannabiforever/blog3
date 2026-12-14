import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Owner sign-in for the web editor (`/write`), with no accounts.
 *
 * You sign in by typing the publishing token once. The cookie then holds
 * `<expiry>.<HMAC-SHA256(token, expiry)>`: it proves the token was known
 * without storing it, and changing `BLOG_PUBLISH_TOKEN` signs everyone out.
 */

export const SESSION_COOKIE = "blog_session";
export const SESSION_DAYS = 30;

const sign = (secret: string, expiry: number) =>
  createHmac("sha256", secret).update(`blog-session:${expiry}`).digest("base64url");

export function createSession(secret: string, now = Date.now()): string {
  const expiry = now + SESSION_DAYS * 24 * 60 * 60 * 1000;
  return `${expiry}.${sign(secret, expiry)}`;
}

export function verifySession(
  cookie: string | undefined,
  secret: string | undefined,
  now = Date.now(),
): boolean {
  if (!cookie || !secret) return false;
  const [expiryText, mac] = cookie.split(".");
  const expiry = Number(expiryText);
  if (!mac || !Number.isSafeInteger(expiry) || expiry <= now) return false;

  const expected = Buffer.from(sign(secret, expiry));
  const given = Buffer.from(mac);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
