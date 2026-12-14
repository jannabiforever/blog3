#!/usr/bin/env node
/**
 * Publish or remove a runtime post on the live site — no rebuild needed.
 *
 *   pnpm blog publish path/to/my-post.md   # slug = filename minus .md
 *   pnpm blog publish draft.md --slug my-post
 *   pnpm blog delete my-post
 *
 * Env:
 *   BLOG_PUBLISH_TOKEN  the same secret configured on Netlify (required)
 *   BLOG_URL            site origin (default: https://www.yujungin.com;
 *                       use http://localhost:5173 against `pnpm dev`)
 */
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { parseArgs } from "node:util";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { slug: { type: "string" } },
});
const [command, target] = positionals;

function usage(message) {
  if (message) console.error(`error: ${message}\n`);
  console.error("usage:\n  pnpm blog publish <file.md> [--slug <slug>]\n  pnpm blog delete <slug>");
  process.exit(1);
}

const token = process.env.BLOG_PUBLISH_TOKEN;
if (!token) usage("set BLOG_PUBLISH_TOKEN");
const origin = (process.env.BLOG_URL ?? "https://www.yujungin.com").replace(/\/$/, "");

async function call(method, slug, body) {
  const res = await fetch(`${origin}/api/posts/${encodeURIComponent(slug)}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { "content-type": "text/markdown; charset=utf-8" }),
    },
    body,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { message: text };
  }
  if (!res.ok) {
    console.error(`${res.status} ${res.statusText}: ${data.message ?? text}`);
    process.exit(1);
  }
  return data;
}

if (command === "publish") {
  if (!target) usage("missing <file.md>");
  const slug = values.slug ?? basename(target).replace(/\.md$/, "");
  const result = await call("PUT", slug, await readFile(target, "utf8"));
  console.log(
    `${result.created ? "Published" : "Updated"}${result.draft ? " (draft)" : ""}: ${result.url}`,
  );
  if (!result.cachePurged) console.warn("warning: cache purge failed; listings may lag.");
} else if (command === "delete") {
  if (!target) usage("missing <slug>");
  const result = await call("DELETE", target);
  console.log(`Deleted: ${result.slug}`);
  if (!result.cachePurged) console.warn("warning: cache purge failed; listings may lag.");
} else {
  usage(command ? `unknown command "${command}"` : undefined);
}
