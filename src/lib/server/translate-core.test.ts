import { describe, expect, it } from "vitest";
import { parseTranslationSource } from "./post-source";
import { needsTranslation, sourceHash } from "./translate-core";

const post = (body: string, draft = false) =>
  `---\ntitle: 제목\ndate: "2026-12-15"\ncategory: 개발\nexcerpt: 제목\n${draft ? "draft: true\n" : ""}---\n\n${body}\n`;

describe("sourceHash", () => {
  it("ignores the publishedAt stamp, so stamping a post doesn't redo its translation", () => {
    const raw = post("본문");
    const stamped = raw.replace("---\n\n", 'publishedAt: "2026-12-15T16:00:00.000Z"\n---\n\n');
    expect(stamped).not.toBe(raw);
    expect(sourceHash(stamped)).toBe(sourceHash(raw));
    expect(sourceHash(post("다른 본문"))).not.toBe(sourceHash(raw));
  });
});

describe("needsTranslation", () => {
  const raw = post("본문");

  it("translates a post with no English version", () => {
    expect(needsTranslation(raw, null)).toBe(true);
  });

  it("skips drafts", () => {
    expect(needsTranslation(post("본문", true), null)).toBe(false);
  });

  it("never overwrites a hand-written English version", () => {
    const manual = parseTranslationSource("x", "---\ntitle: Title\n---\n\nBody\n");
    expect(manual.machineSource).toBeUndefined();
    expect(needsTranslation(raw, manual)).toBe(false);
  });

  it("redoes a machine translation only when the Korean changed", () => {
    const en = (source: string) =>
      parseTranslationSource(
        "x",
        `---\ntitle: Title\nmachine: true\nsource: ${source}\n---\n\nBody\n`,
      );
    expect(needsTranslation(raw, en(sourceHash(raw)))).toBe(false);
    expect(needsTranslation(post("고친 본문"), en(sourceHash(raw)))).toBe(true);
  });
});

describe("translation prompt", () => {
  it("records its version on machine translations", () => {
    const en = parseTranslationSource(
      "x",
      "---\ntitle: Title\nmachine: true\nsource: abc\nprompt: 2026-12-15.2\n---\n\nBody\n",
    );
    expect(en.machineSource).toBe("abc");
  });
});
