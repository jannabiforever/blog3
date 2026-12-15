import { describe, expect, it } from "vitest";
import { autoFrame, mapF, place } from "./space";

describe("spacetime placement", () => {
  it("puts later posts later in t", () => {
    const [a, b] = place(["2026-01-01", "2026-03-02"], 1);
    expect(a.t).toBe(0);
    expect(b.t).toBeCloseTo(2, 5);
  });

  it("maps the frame's own origin to the centre of the diamond", () => {
    expect(mapF(3, 1, { t: 3, x: 1, eta: 0.4, s: 2 })).toEqual([0, 0]);
  });

  it("keeps the frame finite for a universe with one post", () => {
    expect(autoFrame(place(["2026-05-01"], 0), 0)).toEqual({ eta: 0, s: 4 });
  });
});
