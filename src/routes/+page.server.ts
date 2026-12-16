import { getAllPosts } from "$lib/server/posts";
import { postsCacheHeaders } from "$lib/server/cache";
import { feynmanMath } from "$lib/server/feynman-math";
import type { PageServerLoad } from "./$types";

export const prerender = false;

export const load: PageServerLoad = async ({ setHeaders }) => {
  setHeaders(postsCacheHeaders);
  return { posts: await getAllPosts(), math: feynmanMath() };
};
