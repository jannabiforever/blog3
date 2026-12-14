import { fail, redirect } from "@sveltejs/kit";
import { dev } from "$app/environment";
import { env } from "$env/dynamic/private";
import { checkToken } from "$lib/server/auth";
import { createSession, SESSION_COOKIE, SESSION_DAYS } from "$lib/server/session";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals }) => {
  if (locals.owner) redirect(303, "/write");
};

export const actions: Actions = {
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

    cookies.set(SESSION_COOKIE, createSession(env.BLOG_PUBLISH_TOKEN!), {
      path: "/",
      httpOnly: true,
      secure: !dev,
      sameSite: "strict",
      maxAge: SESSION_DAYS * 24 * 60 * 60,
    });
    redirect(303, "/write");
  },
};
