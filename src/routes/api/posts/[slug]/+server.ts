import { error, json } from "@sveltejs/kit";
import { authorize, PRIVATE, run } from "$lib/server/api";
import { requestTranslation } from "$lib/server/auto-translate";
import { MAX_POST_BYTES, publishPost, readPost, unpublishPost } from "$lib/server/publish";
import type { RequestHandler } from "./$types";

export const prerender = false;

/** The stored Markdown (`raw`) and English version (`en`, or null), for editing elsewhere. */
export const GET: RequestHandler = async ({ params, request }) => {
  authorize(request);
  return json(await run(() => readPost(params.slug)), { headers: PRIVATE });
};

export const PUT: RequestHandler = async ({ params, request, url }) => {
  authorize(request);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_POST_BYTES) {
    error(413, "Post is over 1 MB");
  }
  const raw = await request.text();
  const result = await run(() => publishPost(params.slug, raw));
  await requestTranslation(params.slug, url.origin);

  return json(
    {
      slug: params.slug,
      url: new URL(`/posts/${params.slug}`, url).href,
      draft: result.parsed.frontmatter.draft ?? false,
      created: result.created,
      cachePurged: result.cachePurged,
    },
    { status: result.created ? 201 : 200 },
  );
};

export const DELETE: RequestHandler = async ({ params, request }) => {
  authorize(request);
  const { cachePurged } = await run(() => unpublishPost(params.slug));
  return json({ slug: params.slug, deleted: true, cachePurged });
};
