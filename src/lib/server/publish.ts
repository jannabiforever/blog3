import { purgePostsCache } from "./cache";
import { isValidSlug, parsePostSource, type ParsedPost } from "./post-source";
import { fileSlugs } from "./posts";
import { deleteReactions, deleteRuntimePost, getRuntimePost, putRuntimePost } from "./store";

/**
 * Publish/delete runtime posts. Shared by the HTTP API (`/api/posts/[slug]`)
 * and the web editor (`/write`), which both check the owner's credential
 * before calling in here.
 */

export class PublishError extends Error {
  constructor(
    readonly status: 400 | 404 | 409 | 413 | 422,
    message: string,
  ) {
    super(message);
  }
}

export const MAX_POST_BYTES = 1024 * 1024;

/** Slugs the editor uses for its own pages, so a post can't shadow them. */
const RESERVED = new Set(["new", "login", "preview"]);

export function checkSlug(slug: string) {
  if (!isValidSlug(slug) || RESERVED.has(slug)) {
    throw new PublishError(400, "Slug must be lowercase letters and digits separated by hyphens");
  }
  if (fileSlugs.has(slug)) {
    throw new PublishError(409, `“${slug}” is a build-time post in src/post; edit it in the repo`);
  }
}

export interface PublishResult {
  slug: string;
  parsed: ParsedPost;
  created: boolean;
  cachePurged: boolean;
}

export async function publishPost(slug: string, raw: string): Promise<PublishResult> {
  checkSlug(slug);
  if (new TextEncoder().encode(raw).byteLength > MAX_POST_BYTES) {
    throw new PublishError(413, "Post is over 1 MB");
  }

  let parsed: ParsedPost;
  try {
    parsed = parsePostSource(`"${slug}"`, raw);
  } catch (e) {
    throw new PublishError(422, e instanceof Error ? e.message : String(e));
  }

  const created = (await getRuntimePost(slug)) === null;
  await putRuntimePost(slug, raw);
  return { slug, parsed, created, cachePurged: await purgePostsCache() };
}

export async function unpublishPost(slug: string): Promise<{ cachePurged: boolean }> {
  checkSlug(slug);
  if ((await getRuntimePost(slug)) === null) throw new PublishError(404, "No such runtime post");
  await deleteRuntimePost(slug);
  await deleteReactions(slug);
  return { cachePurged: await purgePostsCache() };
}
