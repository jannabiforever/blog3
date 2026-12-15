import { error, redirect } from "@sveltejs/kit";
import { dev } from "$app/environment";
import { env } from "$env/dynamic/private";
import { site } from "$lib/config";
import {
  authOrigin,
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

export const GET: RequestHandler = async ({ url, cookies }) => {
  const app = githubApp(env);
  if (!app) error(503, "Sign in with GitHub isn't set up on this site");

  // Start on the canonical host, so the state cookie is set on the same host
  // GitHub will send the browser back to.
  const origin = authOrigin(url.origin, site.url, dev);
  if (url.origin !== origin) redirect(302, `${origin}${url.pathname}${url.search}`);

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
  redirect(302, authorizeUrl(app, `${origin}${CALLBACK_PATH}`, state));
};
