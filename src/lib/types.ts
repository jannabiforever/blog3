import type { Frontmatter } from "$lib/server/frontmatter";

export interface PostMeta extends Frontmatter {
  slug: string;
  readTime: string;
  /** The English version, when there is one. */
  en?: { title: string; readTime: string };
}

export interface YearGroup {
  year: string;
  items: PostMeta[];
}
