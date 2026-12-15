import { fail, redirect } from "@sveltejs/kit";
import { dev } from "$app/environment";
import { env } from "$env/dynamic/private";
import { site } from "$lib/config";
import { checkToken } from "$lib/server/auth";
import { githubApp } from "$lib/server/github";
import { setSessionCookie } from "$lib/server/session";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, url }) => {
  if (locals.owner) redirect(303, "/write");
  return {
    github: githubApp(env) !== null,
    error: url.searchParams.get("error"),
  };
};

export const actions: Actions = {
  /** Fallback: sign in by pasting BLOG_PUBLISH_TOKEN. */
  default: async ({ request, cookies }) => {
    const token = (await request.formData()).get("token");
    const result = checkToken(
      typeof token === "string" ? token.trim() : null,
      env.BLOG_PUBLISH_TOKEN,
    );

    if (result === "not-configured") {
      return fail(503, { error: "Writing is switched off: BLOG_PUBLISH_TOKEN isn't set." });
    }
    if (result === "unauthorized") return fail(401, { error: "That token doesn't match." });

    const owner = { id: site.ownerGithubId, login: site.ownerGithubLogin };
    setSessionCookie(cookies, env.BLOG_PUBLISH_TOKEN!, owner, !dev);
    redirect(303, "/write");
  },
};
