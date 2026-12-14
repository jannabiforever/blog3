import { dev } from "$app/environment";
import { purgeCache } from "@netlify/cache";

/**
 * CDN caching for pages that list or show posts.
 *
 * These pages are rendered on demand (so runtime posts appear without a
 * rebuild) but cached on Netlify's CDN under the `posts` tag. Publishing or
 * deleting a post purges that tag, so readers get the new version on their
 * next request while every other request is served from the cache. Browsers
 * always revalidate, so they never hold on to a stale listing.
 *
 * A new deploy also clears the CDN cache, so the one-day cap only matters if
 * a purge ever fails.
 */
export const POSTS_CACHE_TAG = "posts";

export const postsCacheHeaders: Record<string, string> = {
  "cache-control": "public, max-age=0, must-revalidate",
  "netlify-cdn-cache-control": "public, durable, s-maxage=86400",
  "netlify-cache-tag": POSTS_CACHE_TAG,
};

/** Purge cached post pages. Returns false (and logs) if the purge failed. */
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
