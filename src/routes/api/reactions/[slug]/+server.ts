import { error, json } from "@sveltejs/kit";
import { env } from "$env/dynamic/private";
import { githubApp } from "$lib/server/github";
import { isPublishedPost } from "$lib/server/posts";
import { isEmoji, summarize, toggleReaction } from "$lib/server/reactions";
import { getReactions, updateReactions } from "$lib/server/store";
import type { RequestHandler } from "./$types";

/**
 * Emoji reactions on a post.
 *
 *   GET  → { counts, mine, user, enabled }   (anyone)
 *   POST emoji=<emoji> → toggles it           (signed-in GitHub users)
 *
 * Fetched by the browser after the (CDN-cached) post page loads, so it is
 * never cached itself.
 */
export const prerender = false;

const noStore = { "cache-control": "private, no-store" };

export const GET: RequestHandler = async ({ params, locals }) => {
  if (!(await isPublishedPost(params.slug))) error(404, "No such post");
  const doc = await getReactions(params.slug);
  return json(
    {
      ...summarize(doc, locals.user?.id ?? null),
      user: locals.user ? { login: locals.user.login } : null,
      enabled: githubApp(env) !== null,
    },
    { headers: noStore },
  );
};

export const POST: RequestHandler = async ({ params, locals, request }) => {
  const user = locals.user;
  if (!user) error(401, "Sign in with GitHub to react");

  const emoji = (await request.formData()).get("emoji");
  if (!isEmoji(emoji)) error(400, "Unknown reaction");
  if (!(await isPublishedPost(params.slug))) error(404, "No such post");

  const doc = await updateReactions(params.slug, (d) => toggleReaction(d, emoji, user.id));
  return json(summarize(doc, user.id), { headers: noStore });
};
