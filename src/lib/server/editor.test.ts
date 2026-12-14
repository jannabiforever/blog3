import { describe, expect, it } from "vitest";
import { emptyFields, fieldsToMarkdown, markdownToFields } from "./editor";
import { parsePostSource } from "./post-source";
import { createSession, verifySession } from "./session";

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

describe("editor session", () => {
  const secret = "x".repeat(40);

  it("accepts its own cookie until it expires", () => {
    const now = Date.UTC(2026, 11, 15);
    const cookie = createSession(secret, now);
    expect(verifySession(cookie, secret, now + 1000)).toBe(true);
    expect(verifySession(cookie, secret, now + 31 * 24 * 3600 * 1000)).toBe(false);
  });

  it("rejects tampered cookies and cookies signed with an old token", () => {
    const cookie = createSession(secret);
    const [expiry, mac] = cookie.split(".");
    expect(verifySession(`${Number(expiry) + 1}.${mac}`, secret)).toBe(false);
    expect(verifySession(cookie, "y".repeat(40))).toBe(false);
    expect(verifySession("garbage", secret)).toBe(false);
    expect(verifySession(undefined, secret)).toBe(false);
    expect(verifySession(cookie, undefined)).toBe(false);
  });
});
