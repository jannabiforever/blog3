import { getAllPosts } from "$lib/server/posts";
import { postsCacheHeaders } from "$lib/server/cache";
import { groupByYear } from "$lib/utils/group";
import type { PageServerLoad } from "./$types";

export const prerender = false;

export const load: PageServerLoad = async ({ setHeaders }) => {
  setHeaders(postsCacheHeaders);
  const posts = await getAllPosts();
  return { groups: groupByYear(posts), count: posts.length };
};
