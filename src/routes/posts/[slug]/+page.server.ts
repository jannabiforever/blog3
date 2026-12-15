import { error } from "@sveltejs/kit";
import { getAllPosts, getRuntimePostHtml } from "$lib/server/posts";
import { postsCacheHeaders } from "$lib/server/cache";
import { universeOf } from "$lib/universes";
import type { PageServerLoad } from "./$types";

export const prerender = false;

export const load: PageServerLoad = async ({ params, setHeaders }) => {
  const all = await getAllPosts();
  const meta = all.find((p) => p.slug === params.slug);
  if (!meta) error(404, `Post “${params.slug}” not found`);

  const html = meta.source === "runtime" ? await getRuntimePostHtml(meta.slug) : null;
  if (meta.source === "runtime" && html === null) error(404, `Post “${params.slug}” not found`);

  // Prev/next and the mini diagram stay inside this post's universe, oldest first.
  const universe = universeOf(meta.category);
  const siblings = all
    .filter((p) => universeOf(p.category).key === universe.key)
    .reverse()
    .map((p) => ({ slug: p.slug, title: p.title, date: p.date }));
  const index = siblings.findIndex((p) => p.slug === meta.slug);

  setHeaders(postsCacheHeaders);
  return {
    meta,
    html,
    universe: universe.key,
    siblings,
    prev: siblings[index - 1] ?? null,
    next: siblings[index + 1] ?? null,
  };
};
