import matter from "gray-matter";
import { decodeFrontmatter, type Frontmatter } from "./frontmatter";

/**
 * Pure helpers shared by build-time (`src/post/*.md`) and runtime (API) posts.
 * No SvelteKit imports, so they're unit-testable with plain Vitest.
 */

/** URL slugs: lowercase letters/digits separated by single hyphens, ≤ 100 chars. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const isValidSlug = (slug: string) => slug.length <= 100 && SLUG.test(slug);

const FRONTMATTER_BLOCK = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/;

/** Estimate reading time at ~200 wpm from the markdown body (frontmatter stripped). */
export function estimateReadTime(raw: string): string {
  const body = raw.replace(FRONTMATTER_BLOCK, "");
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 200))} min`;
}

/** Validate frontmatter, rethrowing with the post's location in the message. */
export function decodeFrontmatterAt(where: string, data: unknown): Frontmatter {
  try {
    return decodeFrontmatter(data);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid frontmatter in ${where}:\n${detail}`, { cause: error });
  }
}

export interface ParsedPost {
  frontmatter: Frontmatter;
  body: string;
  readTime: string;
}

/**
 * Parse a raw Markdown post (frontmatter + body), validating the frontmatter
 * against the same schema as build-time posts. Throws on any problem.
 */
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
