import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { dev } from "$app/environment";
import { getStore } from "@netlify/blobs";
import type { ReactionDoc } from "./reactions";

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

function blobStoreNamed(name: string): PostStore {
  const store = getStore({ name, consistency: "strong" });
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

const store = (): PostStore => (dev ? fileStore() : blobStoreNamed("posts"));

// A post's English version is stored beside it as "<slug>.en". Slugs never contain a dot,
// so the two can't collide.
const EN = ".en";
const enKey = (slug: string) => `${slug}${EN}`;

async function listWhere(keep: (key: string) => boolean): Promise<StoredPost[]> {
  const s = store();
  const keys = (await s.list()).filter(keep);
  const docs = await Promise.all(keys.map(async (key) => ({ slug: key, raw: await s.get(key) })));
  return docs.filter((p): p is StoredPost => p.raw !== null);
}

export const listRuntimePosts = () => listWhere((key) => !key.endsWith(EN));

/** English versions, keyed by the slug of the post they translate. */
export const listRuntimeTranslations = async () =>
  (await listWhere((key) => key.endsWith(EN))).map(({ slug, raw }) => ({
    slug: slug.slice(0, -EN.length),
    raw,
  }));

export const getRuntimePost = (slug: string) => store().get(slug);
export const putRuntimePost = (slug: string, raw: string) => store().set(slug, raw);
export const deleteRuntimePost = (slug: string) => store().delete(slug);

export const getRuntimeTranslation = (slug: string) => store().get(enKey(slug));
export const putRuntimeTranslation = (slug: string, raw: string) => store().set(enKey(slug), raw);
export const deleteRuntimeTranslation = (slug: string) => store().delete(enKey(slug));

// Every machine translation as Claude wrote it, kept after the author edits the English
// version, so the edits can be studied to tune the prompt (/api/translation-review).
// The background function writes the same store directly; keep the name in sync.
export const TRANSLATION_DRAFTS = "translation-drafts";
const draftStore = (): PostStore =>
  dev ? fileStore(".runtime-posts/.translation-drafts") : blobStoreNamed(TRANSLATION_DRAFTS);

export const listTranslationDrafts = async (): Promise<StoredPost[]> => {
  const s = draftStore();
  const docs = await Promise.all(
    (await s.list()).map(async (slug) => ({ slug, raw: await s.get(slug) })),
  );
  return docs.filter((p): p is StoredPost => p.raw !== null);
};
export const putTranslationDraft = (slug: string, raw: string) => draftStore().set(slug, raw);
/** Archives a machine translation unless that exact one is archived already. */
export const keepTranslationDraft = async (slug: string, raw: string) => {
  if ((await draftStore().get(slug)) !== raw) await draftStore().set(slug, raw);
};
export const deleteTranslationDraft = (slug: string) => draftStore().delete(slug);

const reactionBlobs = () => getStore({ name: "reactions", consistency: "strong" });
const reactionFiles = () => fileStore(".runtime-posts/.reactions");

export async function getReactions(slug: string): Promise<ReactionDoc | null> {
  if (dev) {
    const raw = await reactionFiles().get(slug);
    return raw === null ? null : (JSON.parse(raw) as ReactionDoc);
  }
  return (await reactionBlobs().get(slug, { type: "json" })) as ReactionDoc | null;
}

export async function updateReactions(
  slug: string,
  change: (doc: ReactionDoc) => ReactionDoc,
): Promise<ReactionDoc> {
  if (dev) {
    const files = reactionFiles();
    const raw = await files.get(slug);
    const next = change(raw === null ? {} : (JSON.parse(raw) as ReactionDoc));
    await files.set(slug, JSON.stringify(next));
    return next;
  }

  const store = reactionBlobs();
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
  await (dev ? reactionFiles() : reactionBlobs()).delete(slug);
}

// Images pasted into the editor. Keys carry their extension, which sets the served type.
const imageBlobs = () => getStore({ name: "images", consistency: "strong" });
const IMAGE_DIR = ".runtime-posts/.images";

export async function putImage(key: string, bytes: ArrayBuffer): Promise<void> {
  if (dev) {
    await mkdir(IMAGE_DIR, { recursive: true });
    await writeFile(join(IMAGE_DIR, key), new Uint8Array(bytes));
    return;
  }
  await imageBlobs().set(key, bytes);
}

export async function getImage(key: string): Promise<ArrayBuffer | null> {
  if (dev) {
    try {
      const buf = await readFile(join(IMAGE_DIR, key));
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
    } catch {
      return null;
    }
  }
  return imageBlobs().get(key, { type: "arrayBuffer" });
}
