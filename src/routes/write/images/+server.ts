import { uploadImage } from "$lib/server/image-upload";
import type { RequestHandler } from "./$types";

export const prerender = false;

// Owner only: hooks.server.ts gates every non-GET request under /write.
export const POST: RequestHandler = ({ request }) => uploadImage(request);
