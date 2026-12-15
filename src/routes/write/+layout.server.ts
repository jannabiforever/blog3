import type { LayoutServerLoad } from "./$types";

// The editor is private and always live: never prerendered, never cached.
export const prerender = false;

export const load: LayoutServerLoad = async ({ setHeaders }) => {
  setHeaders({ "cache-control": "private, no-store" });
};
