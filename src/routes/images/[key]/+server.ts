import { error } from "@sveltejs/kit";
import { contentTypeOf } from "$lib/server/images";
import { getImage } from "$lib/server/store";
import type { RequestHandler } from "./$types";

export const prerender = false;

// Uploaded images never change under a key, so they cache for good.
export const GET: RequestHandler = async ({ params }) => {
  const type = contentTypeOf(params.key);
  if (!type) error(404, "No such image");
  const bytes = await getImage(params.key);
  if (!bytes) error(404, "No such image");
  return new Response(bytes, {
    headers: {
      "content-type": type,
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
};
