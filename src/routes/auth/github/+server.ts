import { error, redirect } from "@sveltejs/kit";
import { dev } from "$app/environment";
import { env } from "$env/dynamic/private";
import {
  authorizeUrl,
  CALLBACK_PATH,
  githubApp,
  newState,
  NEXT_COOKIE,
  safeNext,
  STATE_COOKIE,
} from "$lib/server/github";
import type { RequestHandler } from "./$types";

export const prerender = false;

/**
 * Step 1 of "Sign in with GitHub": remember where to return (`?next=`), then
 * send the browser to GitHub with a one-time `state` to check on return.
 */
export const GET: RequestHandler = async ({ url, cookies }) => {
  const app = githubApp(env);
  if (!app) error(503, "Sign in with GitHub isn't set up on this site");

  // Lax so they survive the top-level redirect back from github.com.
  const opts = {
    path: "/auth/github",
    httpOnly: true,
    secure: !dev,
    sameSite: "lax",
    maxAge: 600,
  } as const;
  const state = newState();
  cookies.set(STATE_COOKIE, state, opts);
  cookies.set(NEXT_COOKIE, safeNext(url.searchParams.get("next")), opts);
  redirect(302, authorizeUrl(app, `${url.origin}${CALLBACK_PATH}`, state));
};
