import { getAllPosts } from "$lib/server/posts";
import { postsCacheHeaders } from "$lib/server/cache";
import type { PageServerLoad } from "./$types";

// Rendered on demand (CDN-cached) so posts published at runtime show up.
export const prerender = false;

export const load: PageServerLoad = async ({ setHeaders }) => {
  setHeaders(postsCacheHeaders);
  return { posts: await getAllPosts() };
};
