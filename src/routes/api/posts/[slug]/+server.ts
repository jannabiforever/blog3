import { error, json } from "@sveltejs/kit";
import { env } from "$env/dynamic/private";
import { checkBearer } from "$lib/server/auth";
import { purgePostsCache } from "$lib/server/cache";
import { isValidSlug, parsePostSource } from "$lib/server/post-source";
import { fileSlugs } from "$lib/server/posts";
import { deleteRuntimePost, getRuntimePost, putRuntimePost } from "$lib/server/store";
import type { RequestHandler } from "./$types";

/**
 * Owner-only publishing API.
 *
 *   PUT    /api/posts/<slug>   body: the post's raw Markdown (frontmatter + body)
 *   DELETE /api/posts/<slug>
 *
 * Both require `Authorization: Bearer <BLOG_PUBLISH_TOKEN>`. See
 * `scripts/blog.mjs` for a CLI wrapper.
 */
export const prerender = false;

const MAX_BYTES = 1024 * 1024;

function authorize(request: Request) {
  const result = checkBearer(request.headers.get("authorization"), env.BLOG_PUBLISH_TOKEN);
  if (result === "not-configured") throw error(503, "Publishing is disabled on this deployment");
  if (result === "unauthorized") throw error(401, "Unauthorized");
}

function checkSlug(slug: string) {
  if (!isValidSlug(slug)) {
    throw error(400, "Slug must be lowercase letters and digits separated by hyphens");
  }
  if (fileSlugs.has(slug)) {
    throw error(409, `“${slug}” is a build-time post in src/post; edit it in the repo instead`);
  }
}

export const PUT: RequestHandler = async ({ params, request, url }) => {
  authorize(request);
  checkSlug(params.slug);

  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) {
    throw error(413, "Post is over 1 MB");
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BYTES) throw error(413, "Post is over 1 MB");

  let parsed;
  try {
    parsed = parsePostSource(`"${params.slug}"`, raw);
  } catch (e) {
    throw error(422, e instanceof Error ? e.message : String(e));
  }

  const existed = (await getRuntimePost(params.slug)) !== null;
  await putRuntimePost(params.slug, raw);
  const cachePurged = await purgePostsCache();

  return json(
    {
      slug: params.slug,
      url: new URL(`/posts/${params.slug}`, url).href,
      draft: parsed.frontmatter.draft ?? false,
      created: !existed,
      cachePurged,
    },
    { status: existed ? 200 : 201 },
  );
};

export const DELETE: RequestHandler = async ({ params, request }) => {
  authorize(request);
  checkSlug(params.slug);

  if ((await getRuntimePost(params.slug)) === null) throw error(404, "No such runtime post");
  await deleteRuntimePost(params.slug);
  const cachePurged = await purgePostsCache();

  return json({ slug: params.slug, deleted: true, cachePurged });
};
