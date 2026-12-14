import { error, redirect } from "@sveltejs/kit";
import { dev } from "$app/environment";
import { env } from "$env/dynamic/private";
import { authorizeUrl, githubApp, newState, STATE_COOKIE } from "$lib/server/github";
import type { RequestHandler } from "./$types";

export const prerender = false;

/** Step 1: send the browser to GitHub with a one-time `state` to check on return. */
export const GET: RequestHandler = async ({ url, cookies }) => {
  const app = githubApp(env);
  if (!app) error(503, "Sign in with GitHub isn't set up on this deployment");

  const state = newState();
  cookies.set(STATE_COOKIE, state, {
    path: "/write/login/github",
    httpOnly: true,
    secure: !dev,
    sameSite: "lax", // must survive the top-level redirect back from github.com
    maxAge: 10 * 60,
  });
  redirect(302, authorizeUrl(app, `${url.origin}/write/login/github/callback`, state));
};
