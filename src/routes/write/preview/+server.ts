import { error, json } from "@sveltejs/kit";
import { renderMarkdown } from "$lib/server/markdown/render";
import type { RequestHandler } from "./$types";

export const prerender = false;

/** Live preview for the editor: Markdown body in, the post's HTML out. */
export const POST: RequestHandler = async ({ locals, request }) => {
  if (!locals.owner) error(401, "Sign in first");
  const body = (await request.formData()).get("body");
  return json({ html: await renderMarkdown(typeof body === "string" ? body : "") });
};
