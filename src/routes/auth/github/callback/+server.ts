import { redirect } from "@sveltejs/kit";
import { dev } from "$app/environment";
import { env } from "$env/dynamic/private";
import { site } from "$lib/config";
import { MIN_TOKEN_LENGTH } from "$lib/server/auth";
import {
  CALLBACK_PATH,
  githubApp,
  githubUser,
  NEXT_COOKIE,
  safeNext,
  STATE_COOKIE,
  statesMatch,
} from "$lib/server/github";
import { setSessionCookie } from "$lib/server/session";
import type { RequestHandler } from "./$types";

export const prerender = false;

/** Step 2: GitHub sends the browser back here with a `code`. */
export const GET: RequestHandler = async ({ url, cookies }) => {
  const next = safeNext(cookies.get(NEXT_COOKIE));
  const toWrite = next.startsWith("/write");
  const fail = (message: string): never => {
    // Editor sign-ins show the error on the editor's sign-in page; readers just go back.
    redirect(303, toWrite ? `/write/login?error=${encodeURIComponent(message)}` : next);
  };

  const app = githubApp(env);
  const secret = env.BLOG_PUBLISH_TOKEN;
  if (!app || !secret || secret.length < MIN_TOKEN_LENGTH) {
    fail("Sign in with GitHub isn't set up on this site.");
  }

  const expected = cookies.get(STATE_COOKIE);
  cookies.delete(STATE_COOKIE, { path: "/auth/github" });
  cookies.delete(NEXT_COOKIE, { path: "/auth/github" });
  if (!statesMatch(expected, url.searchParams.get("state"))) {
    fail("The sign-in link expired or was tampered with. Try again.");
  }

  const code = url.searchParams.get("code");
  if (!code) fail("GitHub sign-in was cancelled.");

  let user: { id: number; login: string };
  try {
    user = await githubUser(app!, code!, `${url.origin}${CALLBACK_PATH}`);
  } catch (e) {
    fail(e instanceof Error ? e.message : "GitHub sign-in failed.");
  }

  setSessionCookie(cookies, secret!, user!, !dev);
  if (toWrite && user!.id !== site.ownerGithubId) {
    fail(`@${user!.login} can react to posts, but only the blog's owner can write here.`);
  }
  redirect(303, next);
};
