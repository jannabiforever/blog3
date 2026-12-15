import { error } from "@sveltejs/kit";
import { getAllPosts, getRuntimePostHtml } from "$lib/server/posts";
import { postsCacheHeaders } from "$lib/server/cache";
import type { PageServerLoad } from "./$types";

export const prerender = false;

export const load: PageServerLoad = async ({ params, setHeaders }) => {
  const posts = await getAllPosts();
  const index = posts.findIndex((p) => p.slug === params.slug);
  if (index === -1) error(404, `Post “${params.slug}” not found`);

  const meta = posts[index];
  const html = meta.source === "runtime" ? await getRuntimePostHtml(meta.slug) : null;
  if (meta.source === "runtime" && html === null) error(404, `Post “${params.slug}” not found`);

  setHeaders(postsCacheHeaders);
  return {
    meta,
    html,
    prev: index > 0 ? posts[index - 1] : null,
    next: index < posts.length - 1 ? posts[index + 1] : null,
  };
};
