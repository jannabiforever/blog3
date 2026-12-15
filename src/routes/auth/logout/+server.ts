import { redirect } from "@sveltejs/kit";
import { safeNext } from "$lib/server/github";
import { clearSessionCookie } from "$lib/server/session";
import type { RequestHandler } from "./$types";

export const prerender = false;

export const POST: RequestHandler = async ({ request, cookies }) => {
  const next = (await request.formData()).get("next");
  clearSessionCookie(cookies);
  redirect(303, safeNext(typeof next === "string" ? next : null));
};
