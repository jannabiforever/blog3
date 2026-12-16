import { describe, expect, it } from "vitest";
import { decodeFrontmatter, decodeTranslation } from "./frontmatter";

const base = {
  title: "A title",
  date: "2026-06-14",
  category: "Systems",
  excerpt: "A one-line summary.",
};

describe("frontmatter schema", () => {
  it("accepts the required fields", () => {
    expect(() => decodeFrontmatter(base)).not.toThrow();
  });

  it("accepts every optional field", () => {
    expect(() =>
      decodeFrontmatter({
        ...base,
        readTime: "5 min",
        featured: true,
        coverImage: "/covers/example.webp",
        coverCaption: "figure — caption",
        draft: true,
      }),
    ).not.toThrow();
  });

  it.each(["title", "date", "category", "excerpt"] as const)(
    "rejects a missing required field: %s",
    (field) => {
      const partial = { ...base };
      delete (partial as Record<string, unknown>)[field];
      expect(() => decodeFrontmatter(partial)).toThrow();
    },
  );

  it.each(["2026-6-14", "June 14, 2026", "2026/06/14", "26-06-14"])(
    "rejects a non-ISO date: %s",
    (date) => {
      expect(() => decodeFrontmatter({ ...base, date })).toThrow();
    },
  );

  it("rejects a wrongly-typed optional field", () => {
    expect(() => decodeFrontmatter({ ...base, featured: "yes" })).toThrow();
  });
});

describe("translation schema", () => {
  it("needs only a title", () => {
    expect(decodeTranslation({ title: "Drawing a Penrose diagram" }).title).toBe(
      "Drawing a Penrose diagram",
    );
  });

  it("rejects a missing title", () => {
    expect(() => decodeTranslation({})).toThrow();
  });
});

describe("several tags", () => {
  it("accepts a list of categories", () => {
    const fm = decodeFrontmatter({
      title: "t",
      date: "2026-12-15",
      category: ["물리", "수학"],
      excerpt: "t",
    });
    expect(fm.category).toEqual(["물리", "수학"]);
  });

  it("rejects an empty list", () => {
    expect(() =>
      decodeFrontmatter({ title: "t", date: "2026-12-15", category: [], excerpt: "t" }),
    ).toThrow();
  });
});
