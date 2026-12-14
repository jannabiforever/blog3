import { error } from "@sveltejs/kit";
import { getAllPosts, getRuntimePostHtml } from "$lib/server/posts";
import { postsCacheHeaders } from "$lib/server/cache";
import type { PageServerLoad } from "./$types";

// Rendered on demand (CDN-cached): runtime posts can appear at any time, and
// prev/next links on every post must include them.
export const prerender = false;

export const load: PageServerLoad = async ({ params, setHeaders }) => {
  const posts = await getAllPosts();
  const index = posts.findIndex((p) => p.slug === params.slug);
  if (index === -1) throw error(404, `Post “${params.slug}” not found`);

  const meta = posts[index];
  // Runtime posts have no compiled component; their body ships as HTML.
  const html = meta.source === "runtime" ? await getRuntimePostHtml(meta.slug) : null;
  if (meta.source === "runtime" && html === null) {
    throw error(404, `Post “${params.slug}” not found`);
  }

  setHeaders(postsCacheHeaders);
  return {
    meta,
    html,
    prev: index > 0 ? posts[index - 1] : null,
    next: index < posts.length - 1 ? posts[index + 1] : null,
  };
};
