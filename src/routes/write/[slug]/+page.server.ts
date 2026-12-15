import { error, fail, redirect } from "@sveltejs/kit";
import { site } from "$lib/config";
import {
  emptyFields,
  fieldsFromForm,
  fieldsToMarkdown,
  hasTranslation,
  markdownToFields,
  translationToMarkdown,
  type EditorFields,
} from "$lib/server/editor";
import { fileSlugs } from "$lib/server/posts";
import { PublishError, publishPost, setTranslation, unpublishPost } from "$lib/server/publish";
import { getRuntimePost, getRuntimeTranslation } from "$lib/server/store";
import type { Actions, PageServerLoad } from "./$types";

const NEW = "new";

// en-CA formats dates as YYYY-MM-DD.
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: site.timeZone }).format(new Date());

export const load: PageServerLoad = async ({ params }) => {
  if (params.slug === NEW) return { isNew: true, fields: emptyFields(today()) };

  const [raw, rawEn] = await Promise.all([
    getRuntimePost(params.slug),
    getRuntimeTranslation(params.slug),
  ]);
  if (raw === null) {
    if (fileSlugs.has(params.slug)) {
      error(409, "This post lives in the repo (src/post); edit it there.");
    }
    error(404, "No such post");
  }
  return { isNew: false, fields: markdownToFields(params.slug, raw, rawEn) };
};

const failWith = (e: unknown, fields: EditorFields) => {
  if (e instanceof PublishError) return fail(e.status, { error: e.message, fields });
  throw e;
};

export const actions: Actions = {
  save: async ({ params, request }) => {
    const fields = fieldsFromForm(await request.formData());
    const isNew = params.slug === NEW;
    if (!isNew) fields.slug = params.slug; // the slug is fixed once published
    // a title alone is enough to make a URL from; a Korean title slugifies to nothing
    if (isNew && !fields.slug)
      fields.slug = `${fields.date}-${Math.random().toString(36).slice(2, 6)}`;
    // the excerpt is always the title (the editor has no separate summary)
    fields.excerpt = fields.title;

    const missing = (["title", "date", "category", "body"] as const).filter(
      (k) => !fields[k].trim(),
    );
    if (missing.length > 0) {
      return fail(422, { error: `Fill in: ${missing.join(", ")}`, fields });
    }

    // an English version is optional, but if started it needs both a title and a body
    const missingEn = hasTranslation(fields)
      ? (["titleEn", "bodyEn"] as const).filter((k) => !fields[k].trim())
      : [];
    if (missingEn.length > 0) {
      return fail(422, { error: `Fill in (English): ${missingEn.join(", ")}`, fields });
    }

    if (isNew && fields.slug && (await getRuntimePost(fields.slug)) !== null) {
      return fail(409, { error: `A post called “${fields.slug}” already exists.`, fields });
    }

    try {
      // the translation goes first so the cache purge inside publishPost covers both
      await setTranslation(
        fields.slug,
        hasTranslation(fields) ? translationToMarkdown(fields) : null,
      );
      await publishPost(fields.slug, fieldsToMarkdown(fields));
    } catch (e) {
      return failWith(e, fields);
    }
    redirect(303, `/write/${fields.slug}?saved`);
  },

  delete: async ({ params }) => {
    try {
      await unpublishPost(params.slug);
    } catch (e) {
      if (e instanceof PublishError) error(e.status, e.message);
      throw e;
    }
    redirect(303, "/write");
  },
};
