import matter from "gray-matter";
import { decodeFrontmatter, decodeTranslation, type Frontmatter } from "./frontmatter";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const isValidSlug = (slug: string) => slug.length <= 100 && SLUG.test(slug);

const FRONTMATTER_BLOCK = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/;

function estimateReadTime(raw: string): string {
  const body = raw.replace(FRONTMATTER_BLOCK, "");
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 200))} min`;
}

function decodeFrontmatterAt(where: string, data: unknown): Frontmatter {
  try {
    return decodeFrontmatter(data);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid frontmatter in ${where}:\n${detail}`, { cause: error });
  }
}

/** Adds `publishedAt` as the last line of the frontmatter block, leaving the rest untouched. */
export const stampPublishedAt = (raw: string, at: string) =>
  raw.replace(
    /^(---\r?\n[\s\S]*?\r?\n)(---)/,
    (_, head: string, end: string) => `${head}publishedAt: "${at}"\n${end}`,
  );

/**
 * Drops the machine-translation marks (`machine`, `source`, `prompt`) from an English
 * version's frontmatter, so the edited text is kept as hand-written and never redone.
 */
export function asHandWritten(raw: string): string {
  return raw.replace(
    /^(---\r?\n)([\s\S]*?\r?\n)(---)/,
    (_, open: string, head: string, end: string) => {
      const kept = head
        .split(/(?<=\n)/)
        .filter((line) => !/^(machine|source|prompt)\s*:/.test(line))
        .join("");
      return `${open}${kept}${end}`;
    },
  );
}

export interface ParsedPost {
  frontmatter: Frontmatter;
  body: string;
  readTime: string;
}

export interface ParsedTranslation {
  title: string;
  body: string;
  readTime: string;
  /** Hash of the Korean source, set only on machine translations. */
  machineSource?: string;
}

export function parseTranslationSource(where: string, raw: string): ParsedTranslation {
  if (!FRONTMATTER_BLOCK.test(raw)) {
    throw new Error(`Missing frontmatter in ${where}: the translation must start with a --- block`);
  }
  const parsed = matter(raw, {});
  let decoded: ReturnType<typeof decodeTranslation>;
  try {
    decoded = decodeTranslation(parsed.data);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid frontmatter in ${where}:\n${detail}`, { cause: error });
  }
  return {
    title: decoded.title,
    body: parsed.content,
    readTime: estimateReadTime(raw),
    machineSource: decoded.machine ? (decoded.source ?? "") : undefined,
  };
}

export function parsePostSource(where: string, raw: string): ParsedPost {
  if (!FRONTMATTER_BLOCK.test(raw)) {
    throw new Error(`Missing frontmatter in ${where}: the post must start with a --- block`);
  }
  let parsed: matter.GrayMatterFile<string>;
  try {
    // A fresh options object bypasses gray-matter's cache, which keys on content only.
    parsed = matter(raw, {});
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Unreadable frontmatter in ${where}:\n${detail}`, { cause: error });
  }
  const frontmatter = decodeFrontmatterAt(where, parsed.data);
  return {
    frontmatter,
    body: parsed.content,
    readTime: frontmatter.readTime ?? estimateReadTime(raw),
  };
}
