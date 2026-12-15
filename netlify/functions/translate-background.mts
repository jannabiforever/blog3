// Background function (the -background suffix): Netlify answers 202 at once and lets this
// run for up to 15 minutes, which a full-post translation needs. Called by publishPost.
import { purgeCache } from "@netlify/cache";
import { getStore } from "@netlify/blobs";
import { parseTranslationSource } from "../../src/lib/server/post-source";
import { needsTranslation, translatePost } from "../../src/lib/server/translate-core";

const authorized = (req: Request, token: string | undefined) =>
  Boolean(token && token.length >= 32 && req.headers.get("authorization") === `Bearer ${token}`);

const current = async (store: ReturnType<typeof getStore>, slug: string) => {
  const [raw, rawEn] = await Promise.all([
    store.get(slug, { type: "text" }),
    store.get(`${slug}.en`, { type: "text" }),
  ]);
  const existing = rawEn === null ? null : parseTranslationSource(`${slug}.en`, rawEn);
  return { raw, needed: raw !== null && needsTranslation(raw, existing) };
};

export default async (req: Request) => {
  if (!authorized(req, process.env.BLOG_PUBLISH_TOKEN)) return;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const { slug } = (await req.json()) as { slug?: string };
  if (!apiKey || !slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return;

  const store = getStore({ name: "posts", consistency: "strong" });
  const before = await current(store, slug);
  if (!before.needed || before.raw === null) return;

  const english = await translatePost(before.raw, apiKey);

  // The post may have changed while Claude worked: a newer publish asks again, and a
  // translation written by hand in the meantime wins.
  const after = await current(store, slug);
  if (after.raw !== before.raw || !after.needed) return;

  await store.set(`${slug}.en`, english);
  // kept after the author edits the English, for /api/translation-review
  await getStore({ name: "translation-drafts", consistency: "strong" }).set(slug, english);
  await purgeCache({ tags: ["posts"] });
  console.log(`Translated ${slug}`);
};
