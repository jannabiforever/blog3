import { error, json } from "@sveltejs/kit";
import { ImageError, imageKey } from "$lib/server/images";
import { putImage } from "$lib/server/store";
import type { RequestHandler } from "./$types";

export const prerender = false;

// Owner only: hooks.server.ts gates every non-GET request under /write.
export const POST: RequestHandler = async ({ request }) => {
  const file = (await request.formData()).get("file");
  if (!(file instanceof File)) error(400, "No file");
  let key: string;
  try {
    key = imageKey(file.type, file.size);
  } catch (e) {
    if (e instanceof ImageError) error(e.status, e.message);
    throw e;
  }
  await putImage(key, await file.arrayBuffer());
  return json({ url: `/images/${key}` }, { status: 201 });
};
