import { redirect } from "@sveltejs/kit";
import type { LayoutServerLoad } from "./$types";

// The editor is private and always live: never prerendered, never cached.
export const prerender = false;

export const load: LayoutServerLoad = async ({ locals, url, setHeaders }) => {
  setHeaders({ "cache-control": "private, no-store" });
  // hooks.server.ts is the real gate (it also covers actions); this is a backstop.
  if (!locals.owner && !url.pathname.startsWith("/write/login")) redirect(303, "/write/login");
  return { owner: locals.owner };
};
