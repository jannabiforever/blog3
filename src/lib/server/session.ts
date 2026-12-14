import { createHmac, timingSafeEqual } from "node:crypto";
import type { Cookies } from "@sveltejs/kit";

/**
 * Owner sign-in for the web editor (`/write`), with no accounts.
 *
 * You sign in once, with GitHub or by typing the publishing token. The cookie
 * then holds `<expiry>.<HMAC-SHA256(BLOG_PUBLISH_TOKEN, expiry)>`: only the
 * server can mint one, it contains no secret, and changing
 * `BLOG_PUBLISH_TOKEN` signs everyone out.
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

/**
 * Set the session cookie. `SameSite=Lax`, not Strict: the GitHub sign-in
 * returns through a cross-site redirect, and a Strict cookie set there isn't
 * sent on the follow-up request. Every editor write is a POST, which Lax
 * doesn't send cross-site, and SvelteKit also checks the Origin of form posts.
 */
export function setSessionCookie(cookies: Cookies, secret: string, secure: boolean) {
  cookies.set(SESSION_COOKIE, createSession(secret), {
    path: "/",
    httpOnly: true,
    secure,
    sameSite: "lax",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}
