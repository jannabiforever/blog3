import { purgePostsCache } from "./cache";
import {
  isValidSlug,
  parsePostSource,
  parseTranslationSource,
  type ParsedPost,
} from "./post-source";
import { fileSlugs } from "./posts";
import {
  deleteReactions,
  deleteRuntimePost,
  deleteRuntimeTranslation,
  deleteTranslationDraft,
  getRuntimePost,
  putRuntimePost,
  putRuntimeTranslation,
} from "./store";

export class PublishError extends Error {
  constructor(
    readonly status: 400 | 404 | 409 | 413 | 422,
    message: string,
  ) {
    super(message);
  }
}

export const MAX_POST_BYTES = 1024 * 1024;

const RESERVED = new Set(["new", "login", "preview", "images"]);

export function checkSlug(slug: string) {
  if (!isValidSlug(slug) || RESERVED.has(slug)) {
    throw new PublishError(400, "Slug must be lowercase letters and digits separated by hyphens");
  }
  if (fileSlugs.has(slug)) {
    throw new PublishError(409, `“${slug}” is a build-time post in src/post; edit it in the repo`);
  }
}

export interface PublishResult {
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
  return { parsed, created, cachePurged: await purgePostsCache() };
}

/** Saves a post's English version, or removes it when raw is null. Doesn't purge the cache. */
export async function setTranslation(slug: string, raw: string | null): Promise<void> {
  checkSlug(slug);
  if (raw === null) return deleteRuntimeTranslation(slug);
  if (new TextEncoder().encode(raw).byteLength > MAX_POST_BYTES) {
    throw new PublishError(413, "English version is over 1 MB");
  }
  try {
    parseTranslationSource(`English version of "${slug}"`, raw);
  } catch (e) {
    throw new PublishError(422, e instanceof Error ? e.message : String(e));
  }
  await putRuntimeTranslation(slug, raw);
}

export async function unpublishPost(slug: string): Promise<{ cachePurged: boolean }> {
  checkSlug(slug);
  if ((await getRuntimePost(slug)) === null) throw new PublishError(404, "No such runtime post");
  await deleteRuntimePost(slug);
  await deleteRuntimeTranslation(slug);
  await deleteTranslationDraft(slug);
  await deleteReactions(slug);
  return { cachePurged: await purgePostsCache() };
}
