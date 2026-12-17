import { purgePostsCache } from "./cache";
import type { Frontmatter } from "./frontmatter";
import {
  asHandWritten,
  isValidSlug,
  parsePostSource,
  parseTranslationSource,
  stampPublishedAt,
  type ParsedPost,
} from "./post-source";
import {
  deleteReactions,
  deleteRuntimePost,
  deleteRuntimeTranslation,
  deleteTranslationDraft,
  getRuntimePost,
  getRuntimeTranslation,
  keepTranslationDraft,
  listRuntimePosts,
  listRuntimeTranslations,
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
}

export interface PublishResult {
  parsed: ParsedPost;
  created: boolean;
  cachePurged: boolean;
}

function publishedAtOf(stored: string | null): string | null {
  if (stored === null) return null;
  try {
    return parsePostSource("stored post", stored).frontmatter.publishedAt ?? null;
  } catch {
    return null;
  }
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

  // The moment a post first goes public is kept for good: it orders posts of the same date.
  const stored = await getRuntimePost(slug);
  if (!parsed.frontmatter.publishedAt) {
    const at =
      publishedAtOf(stored) ?? (parsed.frontmatter.draft ? null : new Date().toISOString());
    if (at) {
      raw = stampPublishedAt(raw, at);
      parsed = parsePostSource(`"${slug}"`, raw);
    }
  }

  await putRuntimePost(slug, raw);
  return { parsed, created: stored === null, cachePurged: await purgePostsCache() };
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
  if ((await getRuntimePost(slug)) === null) throw new PublishError(404, "No such post");
  await deleteRuntimePost(slug);
  await deleteRuntimeTranslation(slug);
  await deleteTranslationDraft(slug);
  await deleteReactions(slug);
  return { cachePurged: await purgePostsCache() };
}

async function requirePost(slug: string): Promise<string> {
  checkSlug(slug);
  const raw = await getRuntimePost(slug);
  if (raw === null) throw new PublishError(404, "No such post");
  return raw;
}

const isMachine = (slug: string, raw: string) => {
  try {
    return parseTranslationSource(`${slug}.en`, raw).machineSource !== undefined;
  } catch {
    return false;
  }
};

/**
 * Sets the English version of a published post, as the editor does: the same text as
 * stored is left alone (an untouched machine translation stays machine-made), anything
 * else is saved as hand-written, and a machine translation it replaces is archived first.
 */
export async function putEnglish(
  slug: string,
  raw: string,
): Promise<{ changed: boolean; cachePurged: boolean }> {
  await requirePost(slug);
  const stored = await getRuntimeTranslation(slug);
  if (stored === raw) return { changed: false, cachePurged: true };
  if (stored !== null && isMachine(slug, stored)) await keepTranslationDraft(slug, stored);
  await setTranslation(slug, asHandWritten(raw));
  return { changed: true, cachePurged: await purgePostsCache() };
}

/** Removes a post's English version. The caller asks Claude for a new one. */
export async function removeEnglish(slug: string): Promise<{ cachePurged: boolean }> {
  await requirePost(slug);
  const stored = await getRuntimeTranslation(slug);
  if (stored === null) throw new PublishError(404, "No English version");
  if (isMachine(slug, stored)) await keepTranslationDraft(slug, stored);
  await deleteRuntimeTranslation(slug);
  return { cachePurged: await purgePostsCache() };
}

/** A post as stored, with its English version, for editing outside the site. */
export async function readPost(slug: string) {
  const raw = await requirePost(slug);
  const en = await getRuntimeTranslation(slug);
  return { slug, raw, en, enMachine: en !== null && isMachine(slug, en) };
}

export interface PostSummary {
  slug: string;
  title: string;
  date: string;
  category: Frontmatter["category"] | [];
  draft: boolean;
  /** "none", "machine" (Claude's translation) or "hand" (written or edited by hand). */
  en: "none" | "machine" | "hand";
  /** Set when the stored post no longer parses; the site skips such a post. */
  error?: string;
}

/** Every stored post, drafts included, newest first. */
export async function listPosts(): Promise<PostSummary[]> {
  const [posts, translations] = await Promise.all([listRuntimePosts(), listRuntimeTranslations()]);
  const en = new Map(translations.map((t) => [t.slug, t.raw]));
  const englishOf = (slug: string): PostSummary["en"] => {
    const raw = en.get(slug);
    if (raw === undefined) return "none";
    return isMachine(slug, raw) ? "machine" : "hand";
  };
  const summaries = posts.map(({ slug, raw }): PostSummary => {
    try {
      const { frontmatter: f } = parsePostSource(`"${slug}"`, raw);
      return {
        slug,
        title: f.title,
        date: f.date,
        category: f.category,
        draft: f.draft ?? false,
        en: englishOf(slug),
      };
    } catch (e) {
      return {
        slug,
        title: "",
        date: "",
        category: [],
        draft: false,
        en: englishOf(slug),
        error: e instanceof Error ? e.message : String(e),
      };
    }
  });
  return summaries.sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}
