import { error } from "@sveltejs/kit";
import type { PostModule } from "$lib/types";
import type { PageLoad } from "./$types";

const posts = import.meta.glob<PostModule>("/src/post/*.md");

// Components aren't serializable, so the compiled post is resolved in this
// universal load (which re-runs on the client) instead of the server load.
export const load: PageLoad = async ({ params, data }) => {
  if (data.meta.source === "runtime") return { ...data, content: null, contentEn: null };

  const importer = posts[`/src/post/${params.slug}.md`];
  if (!importer) error(404, `Post “${params.slug}” not found`);
  const importerEn = data.meta.en ? posts[`/src/post/${params.slug}.en.md`] : undefined;

  const [mod, modEn] = await Promise.all([importer(), importerEn?.()]);
  return { ...data, content: mod.default, contentEn: modEn?.default ?? null };
};
