import type { PostMeta, PostModule } from "$lib/types";
import { decodeFrontmatterAt, estimateReadTime, parsePostSource } from "./post-source";
import { getRuntimePost, listRuntimePosts } from "./store";
import { renderMarkdown } from "./markdown/render";

/**
 * Server-only post collection.
 *
 * Two sources are merged here:
 *   - "file" posts: `src/post/*.md`, compiled by mdsvex at build time.
 *     Bad frontmatter fails the build loudly, pointing at the file.
 *   - "runtime" posts: published through the owner-only API and kept in
 *     Netlify Blobs (see `./store`). They are validated on publish; one that
 *     somehow fails validation later is logged and skipped rather than taking
 *     the whole site down.
 *
 * Lives under `$lib/server` so SvelteKit guarantees it (and Effect) never
 * reach the client bundle.
 */

const postModules = import.meta.glob<PostModule>("/src/post/*.md");
const rawModules = import.meta.glob("/src/post/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

const slugFromPath = (path: string) => path.split("/").pop()!.replace(/\.md$/, "");

/** Slugs taken by build-time posts; runtime posts may not reuse them. */
export const fileSlugs: ReadonlySet<string> = new Set(Object.keys(postModules).map(slugFromPath));

async function getFilePosts(): Promise<PostMeta[]> {
  return Promise.all(
    Object.entries(postModules).map(async ([path, resolve]) => {
      const { metadata } = await resolve();
      const frontmatter = decodeFrontmatterAt(path, metadata);
      const readTime = frontmatter.readTime ?? estimateReadTime(rawModules[path] ?? "");
      return { ...frontmatter, slug: slugFromPath(path), readTime, source: "file" } as const;
    }),
  );
}

async function getRuntimePosts(): Promise<PostMeta[]> {
  let stored;
  try {
    stored = await listRuntimePosts();
  } catch (error) {
    console.error("Could not list runtime posts; showing build-time posts only.", error);
    return [];
  }

  return stored.flatMap(({ slug, raw }) => {
    if (fileSlugs.has(slug)) return []; // a file post always wins its slug
    try {
      const { frontmatter, readTime } = parsePostSource(`runtime post "${slug}"`, raw);
      return [{ ...frontmatter, slug, readTime, source: "runtime" } as const];
    } catch (error) {
      console.error(error);
      return [];
    }
  });
}

/** All published posts, newest first, with validated frontmatter (drafts excluded). */
export async function getAllPosts(): Promise<PostMeta[]> {
  const [files, runtime] = await Promise.all([getFilePosts(), getRuntimePosts()]);
  return [...files, ...runtime]
    .filter((post) => !post.draft)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Rendered HTML body of a runtime post, or null if it doesn't exist. */
export async function getRuntimePostHtml(slug: string): Promise<string | null> {
  const raw = await getRuntimePost(slug);
  if (raw === null) return null;
  const { body } = parsePostSource(`runtime post "${slug}"`, raw);
  return renderMarkdown(body);
}

/**
 * Whether `slug` is a published post (cheap: no full listing). Used by the
 * reactions API, which runs on every post view.
 */
export async function isPublishedPost(slug: string): Promise<boolean> {
  if (fileSlugs.has(slug)) return true;
  const raw = await getRuntimePost(slug);
  if (raw === null) return false;
  try {
    return !parsePostSource(slug, raw).frontmatter.draft;
  } catch {
    return false;
  }
}
