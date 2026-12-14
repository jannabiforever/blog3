import { error, redirect, type Handle } from "@sveltejs/kit";
import { env } from "$env/dynamic/private";
import { SESSION_COOKIE, verifySession } from "$lib/server/session";

const EDITOR = /^\/write(\/|$)/;
const LOGIN = "/write/login";
const isLoginPath = (path: string) => path === LOGIN || path.startsWith(`${LOGIN}/`);

/**
 * Gate the whole web editor here, not in a layout load: SvelteKit runs form
 * actions and `+server` handlers without running layout loads, so a guard
 * there would leave the save/delete actions open.
 */
export const handle: Handle = async ({ event, resolve }) => {
  const { pathname } = event.url;
  const inEditor = EDITOR.test(pathname);

  // Only the editor cares; skip the HMAC on every public page view.
  event.locals.owner =
    inEditor && verifySession(event.cookies.get(SESSION_COOKIE), env.BLOG_PUBLISH_TOKEN);

  if (inEditor && !event.locals.owner && !isLoginPath(pathname)) {
    if (event.request.method === "GET" || event.request.method === "HEAD") redirect(303, LOGIN);
    error(401, "Sign in first");
  }
  return resolve(event);
};
