import { describe, expect, it } from "vitest";
import { EMOJIS, isEmoji, summarize, toggleReaction } from "./reactions";

describe("reactions", () => {
  it("toggles one emoji per user", () => {
    let doc = toggleReaction({}, "👍", 1);
    doc = toggleReaction(doc, "👍", 2);
    expect(doc["👍"]).toEqual([1, 2]);
    doc = toggleReaction(doc, "👍", 1);
    expect(doc["👍"]).toEqual([2]);
  });

  it("summarizes counts and the viewer's own reactions", () => {
    const doc = { "👍": [1, 2], "🎉": [2] };
    const mine = summarize(doc, 2);
    expect(mine.counts["👍"]).toBe(2);
    expect(mine.counts["❤️"]).toBe(0);
    expect(mine.mine).toEqual(["👍", "🎉"]);
    expect(summarize(doc, null).mine).toEqual([]);
    expect(Object.keys(summarize(null, null).counts)).toEqual([...EMOJIS]);
  });

  it("only accepts the fixed emoji set", () => {
    expect(isEmoji("👍")).toBe(true);
    expect(isEmoji("💩")).toBe(false);
    expect(isEmoji(null)).toBe(false);
  });
});
