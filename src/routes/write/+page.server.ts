import { redirect } from "@sveltejs/kit";
import { parsePostSource } from "$lib/server/post-source";
import { SESSION_COOKIE } from "$lib/server/session";
import { listRuntimePosts } from "$lib/server/store";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async () => {
  const stored = await listRuntimePosts();
  const posts = stored.map(({ slug, raw }) => {
    try {
      const { frontmatter } = parsePostSource(slug, raw);
      return {
        slug,
        title: frontmatter.title,
        date: frontmatter.date,
        draft: frontmatter.draft ?? false,
        error: null,
      };
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      return { slug, title: slug, date: "", draft: false, error };
    }
  });
  posts.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return { posts };
};

export const actions: Actions = {
  logout: async ({ cookies }) => {
    cookies.delete(SESSION_COOKIE, { path: "/" });
    redirect(303, "/write/login");
  },
};
