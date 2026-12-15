import { describe, expect, it } from "vitest";
import { FAN, OFF, layout } from "./layout";

describe("feynman layout", () => {
  it("puts posts one time step apart, oldest first", () => {
    expect(layout([[0], [1], [2]]).map((v) => v.s)).toEqual([1, 2, 3]);
  });

  it("hangs one-tag posts off their line, alternating sides", () => {
    const v = layout([[1], [1], [1]]);
    expect(v.map((x) => x.q)).toEqual([1 + OFF, 1 - OFF, 1 + OFF]);
    expect(v[0].legs).toEqual([{ line: 1, s: 1 }]);
  });

  it("hangs the outer lines' first post outward", () => {
    expect(layout([[0]])[0].q).toBe(-OFF);
    expect(layout([[3]])[0].q).toBe(3 + OFF);
  });

  it("joins a many-tag post to each of its lines, legs leaning apart", () => {
    const [v] = layout([[2, 0]]);
    expect(v.q).toBe(1.5);
    expect(v.legs).toEqual([
      { line: 0, s: 1 - (FAN / 2) * 1.5 },
      { line: 2, s: 1 + (FAN / 2) * 0.5 },
    ]);
  });

  it("never lays two legs on top of each other", () => {
    for (const tags of [
      [0, 1, 2],
      [1, 2, 3],
      [0, 1, 2, 3],
      [0, 1, 3],
    ]) {
      const [v] = layout([tags]);
      const dirs = v.legs.map((l) => Math.atan2(l.line - v.q, l.s - v.s).toFixed(6));
      expect(new Set(dirs).size).toBe(v.legs.length);
    }
  });

  it("never sits a vertex on a line", () => {
    for (const tags of [
      [0, 2],
      [1, 3],
      [0, 1, 2],
      [1, 2, 3],
      [0, 1, 2, 3],
    ]) {
      expect(Number.isInteger(layout([tags])[0].q)).toBe(false);
    }
  });

  it("keeps earlier vertices where they were when a newer post is added", () => {
    const a = layout([[0], [1, 2], [3], [0]]);
    const b = layout([[0], [1, 2], [3], [0], [2]]);
    expect(b.slice(0, 4)).toEqual(a);
  });
});
