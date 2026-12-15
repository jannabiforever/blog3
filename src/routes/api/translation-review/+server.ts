import { json } from "@sveltejs/kit";
import matter from "gray-matter";
import { parseTranslationSource } from "$lib/server/post-source";
import { getRuntimePost, getRuntimeTranslation, listTranslationDrafts } from "$lib/server/store";
import { PROMPT_VERSION } from "$lib/server/translate-prompt";
import type { RequestHandler } from "./$types";

export const prerender = false;

const body = (raw: string) => matter(raw, {}).content.trim();

/**
 * Machine translations next to what the English version is now, for tuning the translation
 * prompt from the author's edits (docs/translation-review.md). Only published posts are
 * listed, and everything here is already public except the untouched machine drafts.
 *
 * status: "edited" (the author rewrote it: the useful case), "untouched" (still the machine
 * draft), "removed" (the English version was deleted).
 */
export const GET: RequestHandler = async () => {
  const drafts = await listTranslationDrafts();
  const items = [];
  for (const draft of drafts) {
    const [korean, current] = await Promise.all([
      getRuntimePost(draft.slug),
      getRuntimeTranslation(draft.slug),
    ]);
    if (korean === null || matter(korean, {}).data.draft === true) continue;

    const machine = parseTranslationSource(`${draft.slug} draft`, draft.raw);
    const now = current === null ? null : parseTranslationSource(`${draft.slug}.en`, current);
    const status =
      now === null ? "removed" : now.machineSource === undefined ? "edited" : "untouched";

    items.push({
      slug: draft.slug,
      status,
      prompt: (matter(draft.raw, {}).data.prompt as string | undefined) ?? null,
      korean: { title: String(matter(korean, {}).data.title ?? ""), body: body(korean) },
      machine: { title: machine.title, body: body(draft.raw) },
      published: now === null ? null : { title: now.title, body: body(current!) },
    });
  }
  return json(
    { prompt: PROMPT_VERSION, items },
    { headers: { "cache-control": "no-store", "x-robots-tag": "noindex" } },
  );
};
