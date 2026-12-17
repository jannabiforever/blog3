import { describe, expect, it } from "vitest";
import {
  asHandWritten,
  isValidSlug,
  parsePostSource,
  parseTranslationSource,
  stampPublishedAt,
} from "./post-source";

const post = (frontmatter: string, body = "Hello world.") =>
  `---\n${frontmatter}\n---\n\n${body}\n`;
const valid = 'title: A title\ndate: "2026-06-14"\ncategory: Systems\nexcerpt: Summary.';

describe("isValidSlug", () => {
  it.each(["a", "my-post", "post-2026", "x1-y2"])("accepts %s", (slug) => {
    expect(isValidSlug(slug)).toBe(true);
  });

  it.each(["", "My-Post", "-a", "a-", "a--b", "a_b", "a/b", "..", "a.md", "a".repeat(101)])(
    "rejects %j",
    (slug) => {
      expect(isValidSlug(slug)).toBe(false);
    },
  );
});

describe("parsePostSource", () => {
  it("parses frontmatter and body, estimating readTime", () => {
    const parsed = parsePostSource("test", post(valid));
    expect(parsed.frontmatter.title).toBe("A title");
    expect(parsed.body.trim()).toBe("Hello world.");
    expect(parsed.readTime).toBe("1 min");
  });

  it("keeps a readTime override", () => {
    expect(parsePostSource("test", post(`${valid}\nreadTime: 9 min`)).readTime).toBe("9 min");
  });

  it("rejects a post without frontmatter", () => {
    expect(() => parsePostSource("test", "Just a body")).toThrow(/Missing frontmatter/);
  });

  it("rejects an unquoted date, naming the post", () => {
    const raw = post(valid.replace('"2026-06-14"', "2026-06-14"));
    expect(() => parsePostSource("my-post", raw)).toThrow(/my-post/);
  });

  it("rejects malformed YAML", () => {
    expect(() => parsePostSource("test", post("title: [unclosed"))).toThrow(/Unreadable/);
  });
});

describe("stampPublishedAt", () => {
  it("adds the timestamp to the frontmatter and leaves the rest as written", () => {
    const raw = `---\n${valid}\n---\n\nBody with --- in it.\n`;
    const stamped = stampPublishedAt(raw, "2026-12-15T16:00:00.000Z");
    expect(stamped).toBe(
      `---\n${valid}\npublishedAt: "2026-12-15T16:00:00.000Z"\n---\n\nBody with --- in it.\n`,
    );
    expect(parsePostSource("test", stamped).frontmatter.publishedAt).toBe(
      "2026-12-15T16:00:00.000Z",
    );
  });
});

describe("asHandWritten", () => {
  it("drops the machine marks and keeps the title and body", () => {
    const raw = "---\ntitle: Hello\nmachine: true\nsource: abc123\nprompt: v3\n---\n\nBody.\n";
    const hand = asHandWritten(raw);
    expect(hand).toBe("---\ntitle: Hello\n---\n\nBody.\n");
    expect(parseTranslationSource("test", hand).machineSource).toBeUndefined();
  });

  it("leaves a hand-written version as it is", () => {
    const raw = "---\ntitle: Hello\n---\n\nmachine: not frontmatter\n";
    expect(asHandWritten(raw)).toBe(raw);
  });
});
