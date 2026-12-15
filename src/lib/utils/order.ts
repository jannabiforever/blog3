const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Newest first. Posts of the same date go by when they were published, then by slug, so the
 * order (and with it each post's place in the diagram) never depends on how they were listed.
 */
export const newestFirst = (
  a: { date: string; publishedAt?: string; slug: string },
  b: { date: string; publishedAt?: string; slug: string },
) =>
  compare(b.date, a.date) ||
  compare(b.publishedAt ?? "", a.publishedAt ?? "") ||
  compare(b.slug, a.slug);
