import { json } from "@sveltejs/kit";
import { authorize, PRIVATE } from "$lib/server/api";
import { listPosts } from "$lib/server/publish";
import type { RequestHandler } from "./$types";

export const prerender = false;

export const GET: RequestHandler = async ({ request }) => {
  authorize(request);
  return json(await listPosts(), { headers: PRIVATE });
};
