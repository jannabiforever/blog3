import { Schema } from "effect";

export const Frontmatter = Schema.Struct({
  title: Schema.String,
  date: Schema.String.pipe(
    Schema.pattern(/^\d{4}-\d{2}-\d{2}$/, {
      message: () => 'must be an ISO date string like "2026-06-14" (quote it in YAML)',
    }),
  ),
  category: Schema.String,
  excerpt: Schema.String,
  readTime: Schema.optional(Schema.String),
  featured: Schema.optional(Schema.Boolean),
  coverCaption: Schema.optional(Schema.String),
  coverImage: Schema.optional(Schema.String),
  draft: Schema.optional(Schema.Boolean),
});

export type Frontmatter = typeof Frontmatter.Type;

export const decodeFrontmatter = Schema.decodeUnknownSync(Frontmatter);
