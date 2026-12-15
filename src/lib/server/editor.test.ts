import matter from "gray-matter";
import { describe, expect, it } from "vitest";
import { emptyFields, fieldsToMarkdown, markdownToFields } from "./editor";
import { parsePostSource } from "./post-source";

const fields = {
  ...emptyFields("2026-12-15"),
  slug: "hello",
  title: "Hello: a post",
  category: "Systems",
  excerpt: 'It\'s a summary — with # and quotes "".',
  draft: true,
  body: "First paragraph with $x^2$.\n\n```rust\nfn main() {}\n```",
};

describe("editor markdown", () => {
  it("produces a post that passes frontmatter validation (date quoted)", () => {
    const raw = fieldsToMarkdown(fields);
    expect(raw).toMatch(/^date: '2026-12-15'$/m);
    const parsed = parsePostSource("test", raw);
    expect(parsed.frontmatter).toMatchObject({ title: fields.title, excerpt: fields.excerpt });
    expect(parsed.frontmatter.draft).toBe(true);
    expect(parsed.frontmatter.featured).toBeUndefined();
  });

  it("round-trips through markdownToFields", () => {
    expect(markdownToFields("hello", fieldsToMarkdown(fields))).toEqual(fields);
  });
});

describe("tags in the editor", () => {
  it("round-trips several tags as a YAML list", () => {
    const raw = fieldsToMarkdown({
      ...emptyFields("2026-12-15"),
      title: "t",
      category: "물리, 수학",
      body: "b",
    });
    expect(matter(raw, {}).data.category).toEqual(["물리", "수학"]);
    expect(markdownToFields("s", raw).category).toBe("물리, 수학");
  });

  it("keeps a single tag a plain string", () => {
    const raw = fieldsToMarkdown({
      ...emptyFields("2026-12-15"),
      title: "t",
      category: "개발",
      body: "b",
    });
    expect(matter(raw, {}).data.category).toBe("개발");
  });
});
