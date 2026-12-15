import { dev } from "$app/environment";
import { purgeCache } from "@netlify/cache";

export const POSTS_CACHE_TAG = "posts";

export const postsCacheHeaders: Record<string, string> = {
  "cache-control": "public, max-age=0, must-revalidate",
  "netlify-cdn-cache-control": "public, durable, s-maxage=86400",
  "netlify-cache-tag": POSTS_CACHE_TAG,
};

export async function purgePostsCache(): Promise<boolean> {
  if (dev) return true;
  try {
    await purgeCache({ tags: [POSTS_CACHE_TAG] });
    return true;
  } catch (error) {
    console.error("Cache purge failed; post pages may be stale for up to a day.", error);
    return false;
  }
}
