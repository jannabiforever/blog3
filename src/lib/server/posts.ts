import type { PostMeta } from "$lib/types";
import { parsePostSource, parseTranslationSource } from "./post-source";
import {
  getRuntimePost,
  getRuntimeTranslation,
  listRuntimePosts,
  listRuntimeTranslations,
} from "./store";
import { renderMarkdown } from "./markdown/render";
import { newestFirst } from "$lib/utils/order";

export type Lang = "ko" | "en";

type English = NonNullable<PostMeta["en"]>;

async function translations(): Promise<Map<string, English>> {
  const out = new Map<string, English>();
  for (const { slug, raw } of await listRuntimeTranslations()) {
    try {
      const { title, readTime } = parseTranslationSource(`English version of "${slug}"`, raw);
      out.set(slug, { title, readTime });
    } catch (error) {
      console.error(error);
    }
  }
  return out;
}

/**
 * Every published post, newest first. A post that doesn't parse is logged and left out.
 * A store that can't be read throws: the pages that list posts are CDN-cached for a day,
 * and an error page isn't cached while an empty blog would be.
 */
export async function getAllPosts(): Promise<PostMeta[]> {
  const [stored, en] = await Promise.all([listRuntimePosts(), translations()]);
  return stored
    .flatMap(({ slug, raw }): PostMeta[] => {
      try {
        const { frontmatter, readTime } = parsePostSource(`post "${slug}"`, raw);
        return [{ ...frontmatter, slug, readTime, en: en.get(slug) }];
      } catch (error) {
        console.error(error);
        return [];
      }
    })
    .filter((post) => !post.draft)
    .sort(newestFirst);
}

export async function getPostHtml(slug: string, lang: Lang = "ko"): Promise<string | null> {
  if (lang === "en") {
    const raw = await getRuntimeTranslation(slug);
    if (raw === null) return null;
    return renderMarkdown(parseTranslationSource(`English version of "${slug}"`, raw).body);
  }
  const raw = await getRuntimePost(slug);
  if (raw === null) return null;
  const { body } = parsePostSource(`post "${slug}"`, raw);
  return renderMarkdown(body);
}

export async function isPublishedPost(slug: string): Promise<boolean> {
  const raw = await getRuntimePost(slug);
  if (raw === null) return false;
  try {
    return !parsePostSource(slug, raw).frontmatter.draft;
  } catch {
    return false;
  }
}
