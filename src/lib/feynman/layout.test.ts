import { describe, expect, it } from "vitest";
import { nearest, strand } from "./layout";

const POSTS = [[0], [1, 0], [2], [0, 2, 3], [3]];

describe("feynman strand", () => {
  it("keeps only the universe's posts, one time step apart, oldest first", () => {
    expect(strand(POSTS, 0).map((p) => [p.post, p.s])).toEqual([
      [0, 1],
      [1, 2],
      [3, 3],
    ]);
  });

  it("lists the other universes a post belongs to", () => {
    expect(strand(POSTS, 0).map((p) => p.others)).toEqual([[], [1], [2, 3]]);
  });

  it("alternates title sides, or keeps them on one side", () => {
    expect(strand(POSTS, 0).map((p) => p.side)).toEqual([-1, 1, -1]);
    expect(strand(POSTS, 0, true, 1).map((p) => p.side)).toEqual([1, -1, 1]);
    expect(strand(POSTS, 0, false).map((p) => p.side)).toEqual([1, 1, 1]);
  });

  it("leaves a universe without posts empty", () => {
    expect(strand([[0], [0]], 2)).toEqual([]);
  });

  it("keeps earlier posts where they were when a newer one is added", () => {
    expect(strand([...POSTS, [0]], 0).slice(0, 3)).toEqual(strand(POSTS, 0));
  });

  it("finds the post nearest in time, the newer on a tie", () => {
    const items = strand(POSTS, 2); // posts 2 and 3
    expect(nearest(items, 0)).toBe(0);
    expect(nearest(items, 4)).toBe(1);
    expect(nearest(strand([[0], [1], [0]], 0), 1)).toBe(1);
    expect(nearest([], 1)).toBe(-1);
  });
});
