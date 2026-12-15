import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";

export const prerender = false;

// Pages are cached for everyone; this tells the page who is looking.
export const GET: RequestHandler = ({ locals }) =>
  json(
    { login: locals.user?.login ?? null, owner: locals.owner },
    { headers: { "cache-control": "private, no-store" } },
  );
