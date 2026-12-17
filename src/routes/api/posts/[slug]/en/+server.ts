import { error, json } from "@sveltejs/kit";
import { authorize, run } from "$lib/server/api";
import { requestTranslation } from "$lib/server/auto-translate";
import { MAX_POST_BYTES, putEnglish, removeEnglish } from "$lib/server/publish";
import type { RequestHandler } from "./$types";

export const prerender = false;

// The English version of a published post: raw Markdown with only `title` in its
// frontmatter. What is sent is kept as hand-written unless it is the stored text unchanged.
export const PUT: RequestHandler = async ({ params, request }) => {
  authorize(request);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_POST_BYTES) {
    error(413, "English version is over 1 MB");
  }
  const raw = await request.text();
  const result = await run(() => putEnglish(params.slug, raw));
  return json({ slug: params.slug, ...result });
};

// Removing the English version asks Claude for a new one, as clearing it in the editor does.
export const DELETE: RequestHandler = async ({ params, request, url }) => {
  authorize(request);
  const { cachePurged } = await run(() => removeEnglish(params.slug));
  await requestTranslation(params.slug, url.origin);
  return json({ slug: params.slug, deleted: true, cachePurged });
};
