import { describe, expect, it } from "vitest";
import { newestFirst } from "./order";

const slugs = (posts: Parameters<typeof newestFirst>[0][]) =>
  [...posts].sort(newestFirst).map((p) => p.slug);

describe("newestFirst", () => {
  it("orders by date first", () => {
    expect(
      slugs([
        { slug: "a", date: "2026-12-15" },
        { slug: "b", date: "2026-12-16" },
      ]),
    ).toEqual(["b", "a"]);
  });

  it("orders posts of one date by when they were published", () => {
    const early = { slug: "z", date: "2026-12-16", publishedAt: "2026-12-15T15:10:00.000Z" };
    const late = { slug: "a", date: "2026-12-16", publishedAt: "2026-12-15T16:20:00.000Z" };
    expect(slugs([early, late])).toEqual(["a", "z"]);
    expect(slugs([late, early])).toEqual(["a", "z"]);
  });

  it("falls back to the slug, whichever way the posts were listed", () => {
    const a = { slug: "a", date: "2026-12-16" };
    const b = { slug: "b", date: "2026-12-16" };
    expect(slugs([a, b])).toEqual(slugs([b, a]));
  });
});
