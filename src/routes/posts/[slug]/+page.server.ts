import { error } from "@sveltejs/kit";
import { getAllPosts, getRuntimePostHtml } from "$lib/server/posts";
import { postsCacheHeaders } from "$lib/server/cache";
import { homeUniverseOf, universesOf } from "$lib/universes";
import type { PageServerLoad } from "./$types";

export const prerender = false;

export const load: PageServerLoad = async ({ params, setHeaders }) => {
  const all = await getAllPosts();
  const meta = all.find((p) => p.slug === params.slug);
  if (!meta) error(404, `Post “${params.slug}” not found`);

  const runtime = meta.source === "runtime";
  const [html, htmlEn] = await Promise.all([
    runtime ? getRuntimePostHtml(meta.slug) : null,
    runtime && meta.en ? getRuntimePostHtml(meta.slug, "en") : null,
  ]);
  if (meta.source === "runtime" && html === null) error(404, `Post “${params.slug}” not found`);

  // Prev/next and the mini diagram stay inside this post's home universe, oldest first.
  const universe = homeUniverseOf(meta.category);
  const siblings = all
    .filter((p) => universesOf(p.category).includes(universe))
    .reverse()
    .map((p) => ({ slug: p.slug, title: p.title, titleEn: p.en?.title, date: p.date }));
  const index = siblings.findIndex((p) => p.slug === meta.slug);

  setHeaders(postsCacheHeaders);
  return {
    meta,
    html,
    htmlEn,
    universe: universe.key,
    siblings,
    prev: siblings[index - 1] ?? null,
    next: siblings[index + 1] ?? null,
  };
};
