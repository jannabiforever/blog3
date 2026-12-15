import matter from "gray-matter";
import { categoriesOf } from "../universes";
import type { Frontmatter } from "./frontmatter";

export interface EditorFields {
  slug: string;
  title: string;
  date: string;
  /** Tags, comma-separated ("물리, 수학"). */
  category: string;
  excerpt: string;
  readTime: string;
  coverImage: string;
  coverCaption: string;
  featured: boolean;
  draft: boolean;
  body: string;
  /** The English version; both empty means there is none. */
  titleEn: string;
  bodyEn: string;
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
  titleEn: "",
  bodyEn: "",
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
    body: str(form.get("body")).replace(/\r\n/g, "\n"),
    titleEn: get("titleEn"),
    bodyEn: str(form.get("bodyEn")).replace(/\r\n/g, "\n"),
  };
}

export function fieldsToMarkdown(f: EditorFields): string {
  const tags = categoriesOf(f.category.split(","));
  const data: Partial<Record<keyof Frontmatter, string | string[] | boolean>> = {
    title: f.title,
    date: f.date,
    category: tags.length === 1 ? tags[0] : tags,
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

export const hasTranslation = (f: EditorFields) => Boolean(f.titleEn || f.bodyEn.trim());

export function translationToMarkdown(f: EditorFields): string {
  return matter.stringify(`\n${f.bodyEn.trim()}\n`, { title: f.titleEn });
}

export function markdownToFields(
  slug: string,
  raw: string,
  rawEn: string | null = null,
): EditorFields {
  const { data, content } = matter(raw, {});
  const en = rawEn === null ? null : matter(rawEn, {});
  const date = data.date instanceof Date ? data.date.toISOString().slice(0, 10) : str(data.date);
  return {
    slug,
    title: str(data.title),
    date,
    category: Array.isArray(data.category)
      ? categoriesOf(data.category.map(str)).join(", ")
      : str(data.category),
    excerpt: str(data.excerpt),
    readTime: str(data.readTime),
    coverImage: str(data.coverImage),
    coverCaption: str(data.coverCaption),
    featured: data.featured === true,
    draft: data.draft === true,
    body: content.trim(),
    titleEn: str(en?.data.title),
    bodyEn: en ? en.content.trim() : "",
  };
}
