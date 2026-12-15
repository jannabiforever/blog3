import { createHmac, timingSafeEqual } from "node:crypto";
import type { Cookies } from "@sveltejs/kit";

export const SESSION_COOKIE = "blog_session";
export const SESSION_DAYS = 30;

export interface SessionUser {
  id: number;
  login: string;
}

const LOGIN = /^[A-Za-z0-9-]{1,39}$/;

const sign = (secret: string, payload: string) =>
  createHmac("sha256", secret).update(`blog-session:${payload}`).digest("base64url");

export function createSession(secret: string, user: SessionUser, now = Date.now()): string {
  if (!Number.isSafeInteger(user.id) || !LOGIN.test(user.login)) {
    throw new Error("Invalid session user");
  }
  const expiry = now + SESSION_DAYS * 24 * 60 * 60 * 1000;
  const payload = `${user.id}.${user.login}.${expiry}`;
  return `${payload}.${sign(secret, payload)}`;
}

export function readSession(
  cookie: string | undefined,
  secret: string | undefined,
  now = Date.now(),
): SessionUser | null {
  if (!cookie || !secret) return null;
  const parts = cookie.split(".");
  if (parts.length !== 4) return null;
  const [idText, login, expiryText, mac] = parts;

  const expected = Buffer.from(sign(secret, `${idText}.${login}.${expiryText}`));
  const given = Buffer.from(mac);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  const id = Number(idText);
  const expiry = Number(expiryText);
  if (!Number.isSafeInteger(id) || !Number.isSafeInteger(expiry) || expiry <= now) return null;
  return { id, login };
}

export function setSessionCookie(
  cookies: Cookies,
  secret: string,
  user: SessionUser,
  secure: boolean,
) {
  cookies.set(SESSION_COOKIE, createSession(secret, user), {
    path: "/",
    httpOnly: true,
    secure,
    // Lax, not Strict: GitHub sign-in returns through a cross-site redirect,
    // and a Strict cookie set there isn't sent on the follow-up request.
    // Every write is a POST, which Lax doesn't send cross-site, and SvelteKit
    // also checks the Origin of form posts.
    sameSite: "lax",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export const clearSessionCookie = (cookies: Cookies) =>
  cookies.delete(SESSION_COOKIE, { path: "/" });
