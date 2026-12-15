import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { dev } from "$app/environment";
import { getStore } from "@netlify/blobs";
import type { ReactionDoc } from "./reactions";

/**
 * Storage for posts published at runtime (through `/api/posts/[slug]`).
 *
 * Production: a Netlify Blobs store, one blob per post (key = slug, value =
 * the raw Markdown including frontmatter). Strong consistency so a post is
 * readable the moment the publish request returns.
 *
 * `pnpm dev`: a gitignored `.runtime-posts/` folder, so the API can be tried
 * locally without a Netlify environment.
 */

export interface StoredPost {
  slug: string;
  raw: string;
}

interface PostStore {
  list(): Promise<string[]>;
  get(slug: string): Promise<string | null>;
  set(slug: string, raw: string): Promise<void>;
  delete(slug: string): Promise<void>;
}

const STORE_NAME = "posts";

function blobStore(): PostStore {
  const store = getStore({ name: STORE_NAME, consistency: "strong" });
  return {
    list: async () => (await store.list()).blobs.map((b) => b.key),
    get: (slug) => store.get(slug, { type: "text" }),
    set: async (slug, raw) => {
      await store.set(slug, raw);
    },
    delete: (slug) => store.delete(slug),
  };
}

function fileStore(dir = ".runtime-posts"): PostStore {
  const path = (slug: string) => join(dir, `${slug}.md`);
  return {
    list: async () => {
      try {
        return (await readdir(dir)).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3));
      } catch {
        return [];
      }
    },
    get: async (slug) => {
      try {
        return await readFile(path(slug), "utf8");
      } catch {
        return null;
      }
    },
    set: async (slug, raw) => {
      await mkdir(dir, { recursive: true });
      await writeFile(path(slug), raw, "utf8");
    },
    delete: (slug) => rm(path(slug), { force: true }),
  };
}

const store = (): PostStore => (dev ? fileStore() : blobStore());

export async function listRuntimePosts(): Promise<StoredPost[]> {
  const s = store();
  const slugs = await s.list();
  const posts = await Promise.all(slugs.map(async (slug) => ({ slug, raw: await s.get(slug) })));
  return posts.filter((p): p is StoredPost => p.raw !== null);
}

export const getRuntimePost = (slug: string) => store().get(slug);
export const putRuntimePost = (slug: string, raw: string) => store().set(slug, raw);
export const deleteRuntimePost = (slug: string) => store().delete(slug);

// ---------------------------------------------------------------------------
// Reactions: one JSON document per post slug (see ./reactions).
// ---------------------------------------------------------------------------

const REACTIONS_STORE = "reactions";

export async function getReactions(slug: string): Promise<ReactionDoc | null> {
  if (dev) {
    const raw = await fileStore(".runtime-posts/.reactions").get(slug);
    return raw === null ? null : (JSON.parse(raw) as ReactionDoc);
  }
  const store = getStore({ name: REACTIONS_STORE, consistency: "strong" });
  return (await store.get(slug, { type: "json" })) as ReactionDoc | null;
}

/**
 * Read-modify-write a post's reactions. In production this uses the blob's
 * ETag as a compare-and-swap, retrying if someone else reacted in between,
 * so two simultaneous clicks can't overwrite each other.
 */
export async function updateReactions(
  slug: string,
  change: (doc: ReactionDoc) => ReactionDoc,
): Promise<ReactionDoc> {
  if (dev) {
    const files = fileStore(".runtime-posts/.reactions");
    const raw = await files.get(slug);
    const next = change(raw === null ? {} : (JSON.parse(raw) as ReactionDoc));
    await files.set(slug, JSON.stringify(next));
    return next;
  }

  const store = getStore({ name: REACTIONS_STORE, consistency: "strong" });
  for (let attempt = 0; attempt < 5; attempt++) {
    const current = await store.getWithMetadata(slug, { type: "json" });
    const next = change((current?.data as ReactionDoc | undefined) ?? {});
    const result = current?.etag
      ? await store.setJSON(slug, next, { onlyIfMatch: current.etag })
      : await store.setJSON(slug, next, { onlyIfNew: true });
    if (result.modified) return next;
  }
  throw new Error("Too many simultaneous reactions; try again");
}

export async function deleteReactions(slug: string): Promise<void> {
  if (dev) return fileStore(".runtime-posts/.reactions").delete(slug);
  await getStore({ name: REACTIONS_STORE, consistency: "strong" }).delete(slug);
}
