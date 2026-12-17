// Shared by the owner-only API routes (/api/posts, /api/images): bearer-token auth and
// PublishError → HTTP error.
import { error } from "@sveltejs/kit";
import { env } from "$env/dynamic/private";
import { checkBearer } from "./auth";
import { PublishError } from "./publish";

export function authorize(request: Request) {
  const result = checkBearer(request.headers.get("authorization"), env.BLOG_PUBLISH_TOKEN);
  if (result === "not-configured") error(503, "Publishing is disabled on this deployment");
  if (result === "unauthorized") error(401, "Unauthorized");
}

export async function run<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof PublishError) error(e.status, e.message);
    throw e;
  }
}

/** Drafts and unpublished English are in these answers: never cache them. */
export const PRIVATE = { "cache-control": "private, no-store" };
