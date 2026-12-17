#!/usr/bin/env node
// Publishing from a terminal (or by Claude): a thin client for the owner-only API
// (/api/posts, /api/images). Needs BLOG_PUBLISH_TOKEN; BLOG_URL points it elsewhere.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { parseArgs } from "node:util";

const USAGE = `usage: pnpm blog <command>

  list [--json]                          every post, drafts included, newest first
  get <slug> [--english]                 print a post's Markdown (or its English version)
  pull <slug> [--dir <dir>]              write <slug>.md (and <slug>.en.md) to edit
  publish <file.md> [--slug <slug>] [--en <file.en.md>]
                                         publish or update (slug = file name by default)
  en <slug> <file.en.md>                 set the English version of a published post
  en <slug> --remove                     remove it (Claude translates the post again)
  image <file>                           upload an image, print its Markdown
  delete <slug>                          delete a post with its English version

env: BLOG_PUBLISH_TOKEN (required), BLOG_URL (default https://yujungin.com)`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    slug: { type: "string" },
    en: { type: "string" },
    dir: { type: "string" },
    json: { type: "boolean" },
    remove: { type: "boolean" },
    english: { type: "boolean" },
    help: { type: "boolean", short: "h" },
  },
});
const [command, ...args] = positionals;

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

function usage(message) {
  if (message) console.error(`error: ${message}\n`);
  console.error(USAGE);
  process.exit(message ? 1 : 0);
}

if (!command || values.help) usage();

const token = process.env.BLOG_PUBLISH_TOKEN;
if (!token) fail("set BLOG_PUBLISH_TOKEN");
const origin = (process.env.BLOG_URL ?? "https://yujungin.com").replace(/\/$/, "");

async function call(method, path, body, contentType = "text/markdown; charset=utf-8") {
  let res;
  try {
    res = await fetch(`${origin}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        ...(typeof body === "string" ? { "content-type": contentType } : {}),
      },
      body,
    });
  } catch (e) {
    fail(`could not reach ${origin}: ${e.cause?.message ?? e.message}`);
  }
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { message: text };
  }
  if (!res.ok) fail(`${res.status} ${res.statusText}: ${data.message ?? text}`);
  return data;
}

const postPath = (slug, rest = "") => `/api/posts/${encodeURIComponent(slug)}${rest}`;
const need = (value, what) => value ?? usage(`missing ${what}`);
const warnPurge = (result) => {
  if (result.cachePurged === false) console.warn("warning: cache purge failed; listings may lag.");
};

const commands = {
  async list() {
    const posts = await call("GET", "/api/posts");
    if (values.json) return console.log(JSON.stringify(posts, null, 2));
    if (posts.length === 0) return console.log("(no posts)");
    for (const p of posts) {
      const tags = [p.category].flat().join(", ");
      const flags = [p.draft && "draft", p.en !== "none" && `en:${p.en}`, p.error && "BROKEN"]
        .filter(Boolean)
        .join(" ");
      console.log(`${p.date || "????-??-??"}  ${p.slug}  ${p.title}  [${tags}]  ${flags}`.trim());
      if (p.error) console.log(`    ${p.error.split("\n").join("\n    ")}`);
    }
  },

  async get(slug = need(args[0], "<slug>")) {
    const post = await call("GET", postPath(slug));
    if (!values.english) return process.stdout.write(post.raw);
    if (post.en === null) fail(`"${slug}" has no English version`);
    process.stdout.write(post.en);
  },

  async pull(slug = need(args[0], "<slug>")) {
    const post = await call("GET", postPath(slug));
    const dir = values.dir ?? ".";
    await mkdir(dir, { recursive: true });
    const file = join(dir, `${slug}.md`);
    await writeFile(file, post.raw);
    console.log(file);
    if (post.en !== null) {
      const enFile = join(dir, `${slug}.en.md`);
      await writeFile(enFile, post.en);
      console.log(`${enFile}${post.enMachine ? "  (machine translation)" : ""}`);
    }
  },

  async publish(file = need(args[0], "<file.md>")) {
    const slug = values.slug ?? basename(file).replace(/\.md$/, "");
    const raw = await readFile(file, "utf8");
    const en = values.en === undefined ? undefined : await readFile(values.en, "utf8");
    const result = await call("PUT", postPath(slug), raw);
    console.log(
      `${result.created ? "Published" : "Updated"}${result.draft ? " (draft)" : ""}: ${result.url}`,
    );
    // After the post: the API needs it to exist. A hand-written English version sent now
    // wins over the translation the publish may have just asked Claude for.
    if (en !== undefined) {
      const r = await call("PUT", postPath(slug, "/en"), en);
      console.log(r.changed ? "English version saved." : "English version unchanged.");
      warnPurge(r);
    } else if (!result.draft) {
      console.log("English: kept if written by hand, otherwise Claude (re)translates it.");
    }
    warnPurge(result);
  },

  async en(slug = need(args[0], "<slug>")) {
    if (values.remove) {
      const r = await call("DELETE", postPath(slug, "/en"));
      console.log(`Removed the English version of ${slug}; Claude will translate it again.`);
      return warnPurge(r);
    }
    const r = await call(
      "PUT",
      postPath(slug, "/en"),
      await readFile(need(args[1], "<file.en.md>"), "utf8"),
    );
    console.log(r.changed ? `English version of ${slug} saved.` : "Unchanged.");
    warnPurge(r);
  },

  async image(file = need(args[0], "<file>")) {
    const types = {
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".gif": "image/gif",
      ".webp": "image/webp",
      ".avif": "image/avif",
    };
    const type = types[extname(file).toLowerCase()];
    if (!type) fail("PNG, JPEG, GIF, WebP or AVIF only");
    const form = new FormData();
    form.set("file", new Blob([await readFile(file)], { type }), basename(file));
    const { url } = await call("POST", "/api/images", form);
    console.log(`![](${url})`);
  },

  async delete(slug = need(args[0], "<slug>")) {
    const result = await call("DELETE", postPath(slug));
    console.log(`Deleted: ${result.slug}`);
    warnPurge(result);
  },
};

const run = commands[command];
if (!run) usage(`unknown command "${command}"`);
await run();
