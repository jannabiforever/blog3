import { error, json } from "@sveltejs/kit";
import { env } from "$env/dynamic/private";
import { checkBearer } from "$lib/server/auth";
import { requestTranslation } from "$lib/server/auto-translate";
import { MAX_POST_BYTES, PublishError, publishPost, unpublishPost } from "$lib/server/publish";
import type { RequestHandler } from "./$types";

export const prerender = false;

function authorize(request: Request) {
  const result = checkBearer(request.headers.get("authorization"), env.BLOG_PUBLISH_TOKEN);
  if (result === "not-configured") error(503, "Publishing is disabled on this deployment");
  if (result === "unauthorized") error(401, "Unauthorized");
}

async function run<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof PublishError) error(e.status, e.message);
    throw e;
  }
}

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
