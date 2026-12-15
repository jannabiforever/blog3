import type { Component } from "svelte";
import type { Frontmatter } from "$lib/server/frontmatter";

export interface PostMeta extends Frontmatter {
  slug: string;
  readTime: string;
  source: "file" | "runtime";
  /** The English version, when there is one. */
  en?: { title: string; readTime: string };
}

export interface PostModule {
  default: Component;
  metadata: unknown;
}

export interface YearGroup {
  year: string;
  items: PostMeta[];
}
