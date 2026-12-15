import type { Component } from "svelte";
import type { Frontmatter } from "$lib/server/frontmatter";

/** Post metadata used by listings (frontmatter + derived slug; readTime always resolved). */
export interface PostMeta extends Frontmatter {
  slug: string;
  readTime: string;
  /** "file": `src/post/*.md`, compiled at build time. "runtime": published through the API. */
  source: "file" | "runtime";
}

/** A compiled markdown module as produced by mdsvex. `metadata` is unvalidated. */
export interface PostModule {
  default: Component;
  metadata: unknown;
}

/** Posts bucketed by year for the Archive view. */
export interface YearGroup {
  year: string;
  items: PostMeta[];
}
