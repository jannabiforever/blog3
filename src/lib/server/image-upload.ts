import { error, json } from "@sveltejs/kit";
import { ImageError, imageKey } from "./images";
import { putImage } from "./store";

/** Stores the multipart `file` field of an upload and answers with its URL. */
export async function uploadImage(request: Request): Promise<Response> {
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
}
