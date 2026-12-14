import { error, redirect, type Handle } from "@sveltejs/kit";
import { building } from "$app/environment";
import { env } from "$env/dynamic/private";
import { site } from "$lib/config";
import { readSession, SESSION_COOKIE } from "$lib/server/session";

const EDITOR = /^\/write(\/|$)/;
const LOGIN = "/write/login";

/**
 * Who's signed in (any GitHub user, or the owner) and the gate for the
 * editor. The gate lives here, not in a layout load: SvelteKit runs form
 * actions and `+server` handlers without running layout loads, so a guard
 * there would leave the save/delete actions open.
 */
export const handle: Handle = async ({ event, resolve }) => {
  // Prerendering (About, Subscribe) has no request cookies or runtime env.
  if (building) {
    event.locals.user = null;
    event.locals.owner = false;
    return resolve(event);
  }

  const user = readSession(event.cookies.get(SESSION_COOKIE), env.BLOG_PUBLISH_TOKEN);
  event.locals.user = user;
  event.locals.owner = user?.id === site.ownerGithubId;

  const { pathname } = event.url;
  if (EDITOR.test(pathname) && !event.locals.owner && pathname !== LOGIN) {
    if (event.request.method !== "GET" && event.request.method !== "HEAD") {
      error(user ? 403 : 401, user ? "Only the owner can write here" : "Sign in first");
    }
    redirect(
      303,
      user ? `${LOGIN}?error=${encodeURIComponent(`@${user.login} can't write here.`)}` : LOGIN,
    );
  }
  return resolve(event);
};
