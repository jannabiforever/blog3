import type { PostMeta, PostModule } from "$lib/types";
import {
  decodeFrontmatterAt,
  estimateReadTime,
  parsePostSource,
  parseTranslationSource,
} from "./post-source";
import {
  getRuntimePost,
  getRuntimeTranslation,
  listRuntimePosts,
  listRuntimeTranslations,
} from "./store";
import { renderMarkdown } from "./markdown/render";
import { newestFirst } from "$lib/utils/order";

export type Lang = "ko" | "en";

// src/post/<slug>.md is a post; src/post/<slug>.en.md is its English version.
const isTranslation = (path: string) => path.endsWith(".en.md");
const only = <T>(mods: Record<string, T>, keep: boolean) =>
  Object.fromEntries(Object.entries(mods).filter(([p]) => isTranslation(p) === keep));

const allModules = import.meta.glob<PostModule>("/src/post/*.md");
const allRaw = import.meta.glob("/src/post/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;
const postModules = only(allModules, false);
const rawModules = only(allRaw, false);
const rawTranslations = only(allRaw, true);

const slugFromPath = (path: string) =>
  path
    .split("/")
    .pop()!
    .replace(/(\.en)?\.md$/, "");

export const fileSlugs: ReadonlySet<string> = new Set(Object.keys(postModules).map(slugFromPath));

type English = NonNullable<PostMeta["en"]>;

function fileTranslations(): Map<string, English> {
  const out = new Map<string, English>();
  for (const [path, raw] of Object.entries(rawTranslations)) {
    const { title, readTime } = parseTranslationSource(path, raw);
    out.set(slugFromPath(path), { title, readTime });
  }
  return out;
}

async function getFilePosts(): Promise<PostMeta[]> {
  const en = fileTranslations();
  return Promise.all(
    Object.entries(postModules).map(async ([path, resolve]) => {
      const { metadata } = await resolve();
      const frontmatter = decodeFrontmatterAt(path, metadata);
      const readTime = frontmatter.readTime ?? estimateReadTime(rawModules[path] ?? "");
      const slug = slugFromPath(path);
      return { ...frontmatter, slug, readTime, source: "file", en: en.get(slug) } as const;
    }),
  );
}

async function runtimeTranslations(): Promise<Map<string, English>> {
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

async function getRuntimePosts(): Promise<PostMeta[]> {
  let stored;
  let en: Map<string, English>;
  try {
    [stored, en] = await Promise.all([listRuntimePosts(), runtimeTranslations()]);
  } catch (error) {
    console.error("Could not list runtime posts; showing build-time posts only.", error);
    return [];
  }

  return stored.flatMap(({ slug, raw }) => {
    if (fileSlugs.has(slug)) return []; // a file post always wins its slug
    try {
      const { frontmatter, readTime } = parsePostSource(`runtime post "${slug}"`, raw);
      return [{ ...frontmatter, slug, readTime, source: "runtime", en: en.get(slug) } as const];
    } catch (error) {
      console.error(error);
      return [];
    }
  });
}

export async function getAllPosts(): Promise<PostMeta[]> {
  const [files, runtime] = await Promise.all([getFilePosts(), getRuntimePosts()]);
  return [...files, ...runtime].filter((post) => !post.draft).sort(newestFirst);
}

export async function getRuntimePostHtml(slug: string, lang: Lang = "ko"): Promise<string | null> {
  if (lang === "en") {
    const raw = await getRuntimeTranslation(slug);
    if (raw === null) return null;
    return renderMarkdown(parseTranslationSource(`English version of "${slug}"`, raw).body);
  }
  const raw = await getRuntimePost(slug);
  if (raw === null) return null;
  const { body } = parsePostSource(`runtime post "${slug}"`, raw);
  return renderMarkdown(body);
}

export async function isPublishedPost(slug: string): Promise<boolean> {
  if (fileSlugs.has(slug)) return true;
  const raw = await getRuntimePost(slug);
  if (raw === null) return false;
  try {
    return !parsePostSource(slug, raw).frontmatter.draft;
  } catch {
    return false;
  }
}
