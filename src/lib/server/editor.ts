import matter from "gray-matter";
import type { Frontmatter } from "./frontmatter";

/**
 * Converts between the web editor's form fields and a post's raw Markdown
 * (YAML frontmatter + body) — the same format as `src/post/*.md` files, so a
 * post written in the editor could be dropped into the repo unchanged.
 */

export interface EditorFields {
  slug: string;
  title: string;
  date: string;
  category: string;
  excerpt: string;
  readTime: string;
  coverImage: string;
  coverCaption: string;
  featured: boolean;
  draft: boolean;
  body: string;
}

export const emptyFields = (today: string): EditorFields => ({
  slug: "",
  title: "",
  date: today,
  category: "",
  excerpt: "",
  readTime: "",
  coverImage: "",
  coverCaption: "",
  featured: false,
  draft: false,
  body: "",
});

const str = (value: unknown) => (typeof value === "string" ? value : "");

export function fieldsFromForm(form: FormData): EditorFields {
  const get = (key: string) => str(form.get(key)).trim();
  return {
    slug: get("slug"),
    title: get("title"),
    date: get("date"),
    category: get("category"),
    excerpt: get("excerpt"),
    readTime: get("readTime"),
    coverImage: get("coverImage"),
    coverCaption: get("coverCaption"),
    featured: form.get("featured") === "on",
    draft: form.get("draft") === "on",
    // Keep the body's own whitespace; only normalise line endings.
    body: str(form.get("body")).replace(/\r\n/g, "\n"),
  };
}

/** Build the raw Markdown. Empty optional fields are left out of the frontmatter. */
export function fieldsToMarkdown(f: EditorFields): string {
  const data: Partial<Record<keyof Frontmatter, string | boolean>> = {
    title: f.title,
    date: f.date,
    category: f.category,
    excerpt: f.excerpt,
  };
  if (f.readTime) data.readTime = f.readTime;
  if (f.coverImage) data.coverImage = f.coverImage;
  if (f.coverCaption) data.coverCaption = f.coverCaption;
  if (f.featured) data.featured = true;
  if (f.draft) data.draft = true;

  const body = f.body.trim() ? `\n${f.body.trim()}\n` : "\n";
  // js-yaml (via gray-matter) quotes ISO-looking dates, as the schema requires.
  return matter.stringify(body, data);
}

/** Load an existing post's raw Markdown back into editor fields. */
export function markdownToFields(slug: string, raw: string): EditorFields {
  const { data, content } = matter(raw, {});
  const date = data.date instanceof Date ? data.date.toISOString().slice(0, 10) : str(data.date);
  return {
    slug,
    title: str(data.title),
    date,
    category: str(data.category),
    excerpt: str(data.excerpt),
    readTime: str(data.readTime),
    coverImage: str(data.coverImage),
    coverCaption: str(data.coverCaption),
    featured: data.featured === true,
    draft: data.draft === true,
    body: content.trim(),
  };
}
