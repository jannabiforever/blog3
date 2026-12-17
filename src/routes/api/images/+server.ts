import { authorize } from "$lib/server/api";
import { uploadImage } from "$lib/server/image-upload";
import type { RequestHandler } from "./$types";

export const prerender = false;

// The editor's image upload (POST /write/images), for `pnpm blog image`.
export const POST: RequestHandler = ({ request }) => {
  authorize(request);
  return uploadImage(request);
};
