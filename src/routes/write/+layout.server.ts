import type { LayoutServerLoad } from "./$types";

export const prerender = false;

export const load: LayoutServerLoad = async ({ setHeaders }) => {
  setHeaders({ "cache-control": "private, no-store" });
};
