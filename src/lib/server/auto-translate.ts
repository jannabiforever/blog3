import { dev } from "$app/environment";
import { env } from "$env/dynamic/private";
import { parseTranslationSource } from "./post-source";
import {
  getRuntimePost,
  getRuntimeTranslation,
  putRuntimeTranslation,
  putTranslationDraft,
} from "./store";
import { needsTranslation, translatePost } from "./translate-core";

/**
 * After a publish, makes the English version with Claude when the post has none, or when
 * its machine translation was made from an older Korean source. Hand-written English
 * versions are left alone. Without ANTHROPIC_API_KEY this does nothing.
 */
export async function requestTranslation(slug: string, origin: string): Promise<void> {
  if (!env.ANTHROPIC_API_KEY) return;
  const [raw, rawEn] = await Promise.all([getRuntimePost(slug), getRuntimeTranslation(slug)]);
  if (raw === null) return;
  const existing = rawEn === null ? null : parseTranslationSource(`${slug}.en`, rawEn);
  if (!needsTranslation(raw, existing)) return;

  if (dev) {
    // no background functions under `pnpm dev`: translate in-process, without waiting
    translatePost(raw, env.ANTHROPIC_API_KEY)
      .then(async (english) => {
        // as the background function does: a newer publish asks again, and English
        // written by hand in the meantime wins
        const [nowRaw, nowEn] = await Promise.all([
          getRuntimePost(slug),
          getRuntimeTranslation(slug),
        ]);
        const nowExisting = nowEn === null ? null : parseTranslationSource(`${slug}.en`, nowEn);
        if (nowRaw !== raw || !needsTranslation(raw, nowExisting)) return;
        await putRuntimeTranslation(slug, english);
        await putTranslationDraft(slug, english);
      })
      .catch((e) => console.error(`Translating ${slug} failed:`, e));
    return;
  }

  try {
    const res = await fetch(new URL("/.netlify/functions/translate-background", origin), {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.BLOG_PUBLISH_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ slug }),
    });
    if (res.status !== 202) console.error(`Translation request for ${slug}: HTTP ${res.status}`);
  } catch (e) {
    console.error(`Translation request for ${slug} failed:`, e);
  }
}
