import { redirect } from "@sveltejs/kit";
import { dev } from "$app/environment";
import { env } from "$env/dynamic/private";
import { site } from "$lib/config";
import { MIN_TOKEN_LENGTH } from "$lib/server/auth";
import { githubApp, githubUserId, STATE_COOKIE, statesMatch } from "$lib/server/github";
import { setSessionCookie } from "$lib/server/session";
import type { RequestHandler } from "./$types";

export const prerender = false;

function back(message: string): never {
  redirect(303, `/write/login?error=${encodeURIComponent(message)}`);
}

/** Step 2: GitHub sends the browser back here with a `code`; check it's the owner. */
export const GET: RequestHandler = async ({ url, cookies }) => {
  const app = githubApp(env);
  const secret = env.BLOG_PUBLISH_TOKEN;
  if (!app || !secret || secret.length < MIN_TOKEN_LENGTH) {
    back("Sign in with GitHub isn't set up on this deployment.");
  }

  const expected = cookies.get(STATE_COOKIE);
  cookies.delete(STATE_COOKIE, { path: "/write/login/github" });
  if (!statesMatch(expected, url.searchParams.get("state"))) {
    back("The sign-in link expired or was tampered with. Try again.");
  }

  const code = url.searchParams.get("code");
  if (!code) back("GitHub sign-in was cancelled.");

  let id: number;
  try {
    id = await githubUserId(app, code, `${url.origin}/write/login/github/callback`);
  } catch (e) {
    back(e instanceof Error ? e.message : "GitHub sign-in failed.");
  }
  if (id !== site.ownerGithubId) back("That GitHub account isn't allowed to write here.");

  setSessionCookie(cookies, secret, !dev);
  redirect(303, "/write");
};
