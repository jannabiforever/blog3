import { error, json } from "@sveltejs/kit";
import { env } from "$env/dynamic/private";
import { checkBearer } from "$lib/server/auth";
import { MAX_POST_BYTES, PublishError, publishPost, unpublishPost } from "$lib/server/publish";
import type { RequestHandler } from "./$types";

/**
 * Owner-only publishing API (the web editor at `/write` does the same thing
 * from the browser).
 *
 *   PUT    /api/posts/<slug>   body: the post's raw Markdown (frontmatter + body)
 *   DELETE /api/posts/<slug>
 *
 * Both require `Authorization: Bearer <BLOG_PUBLISH_TOKEN>`. See
 * `scripts/blog.mjs` for a CLI wrapper.
 */
export const prerender = false;

function authorize(request: Request) {
  const result = checkBearer(request.headers.get("authorization"), env.BLOG_PUBLISH_TOKEN);
  if (result === "not-configured") throw error(503, "Publishing is disabled on this deployment");
  if (result === "unauthorized") throw error(401, "Unauthorized");
}

async function run<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof PublishError) throw error(e.status, e.message);
    throw e;
  }
}

export const PUT: RequestHandler = async ({ params, request, url }) => {
  authorize(request);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_POST_BYTES) {
    throw error(413, "Post is over 1 MB");
  }
  const raw = await request.text();
  const result = await run(() => publishPost(params.slug, raw));

  return json(
    {
      slug: result.slug,
      url: new URL(`/posts/${result.slug}`, url).href,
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
