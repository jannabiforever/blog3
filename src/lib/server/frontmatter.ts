import { Schema } from "effect";

export const Frontmatter = Schema.Struct({
  title: Schema.String,
  date: Schema.String.pipe(
    Schema.pattern(/^\d{4}-\d{2}-\d{2}$/, {
      message: () => 'must be an ISO date string like "2026-06-14" (quote it in YAML)',
    }),
  ),
  // one tag, or several ("category: [물리, 수학]"); the first decides the post's home universe
  category: Schema.Union(Schema.String, Schema.NonEmptyArray(Schema.String)),
  excerpt: Schema.String,
  readTime: Schema.optional(Schema.String),
  featured: Schema.optional(Schema.Boolean),
  coverCaption: Schema.optional(Schema.String),
  coverImage: Schema.optional(Schema.String),
  draft: Schema.optional(Schema.Boolean),
  // when a runtime post first went public; orders posts that share a date (set on publish)
  publishedAt: Schema.optional(
    Schema.String.pipe(
      Schema.pattern(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/, {
        message: () => 'must be a UTC timestamp like "2026-06-14T09:30:00.000Z"',
      }),
    ),
  ),
});

export type Frontmatter = typeof Frontmatter.Type;

export const decodeFrontmatter = Schema.decodeUnknownSync(Frontmatter);

// An English version sits beside a post and carries only what differs: its own title.
// Date, category and the rest come from the Korean original. A machine translation also
// records a hash of the Korean source it was made from, so a stale one can be redone, and
// the version of the translation prompt that made it.
export const Translation = Schema.Struct({
  title: Schema.String,
  machine: Schema.optional(Schema.Boolean),
  source: Schema.optional(Schema.String),
  prompt: Schema.optional(Schema.String),
});
export type Translation = typeof Translation.Type;
export const decodeTranslation = Schema.decodeUnknownSync(Translation);
