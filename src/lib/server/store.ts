import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { dev } from "$app/environment";
import { getStore } from "@netlify/blobs";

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
