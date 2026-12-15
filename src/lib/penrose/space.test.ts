import { describe, expect, it } from "vitest";
import { VIEW, mapF, place } from "./space";

describe("spacetime placement", () => {
  it("spaces posts evenly in t, by order alone", () => {
    expect(place(4, 1).map((e) => e.t)).toEqual([0, 1, 2, 3]);
  });

  it("leaves earlier posts where they were when a newer one is added", () => {
    expect(place(6, 2).slice(0, 5)).toEqual(place(5, 2));
  });

  it("keeps every pair of posts apart, however many there are", () => {
    const events = place(300, 3);
    let nearest = Infinity;
    events.forEach((a, i) => {
      for (let j = i + 1; j < Math.min(events.length, i + 60); j++) {
        nearest = Math.min(nearest, Math.hypot(events[j].t - a.t, events[j].x - a.x));
      }
    });
    expect(nearest).toBeGreaterThan(0.9);
    expect(Math.max(...events.map((e) => Math.abs(e.x)))).toBeLessThanOrEqual(1.9);
  });

  it("maps the frame's own origin to the centre of the diamond", () => {
    expect(mapF(3, 1, { t: 3, x: 1, eta: 0.4, s: 2 })).toEqual([0, 0]);
  });

  it("shows a post's nearest neighbour inside the diamond, unboosted, in every universe", () => {
    expect(VIEW.eta).toBe(0);
    for (const universe of [1, 2, 3, 4]) {
      for (const count of [2, 3, 40]) {
        const events = place(count, universe);
        events.forEach((p, i) => {
          const near = Math.min(
            ...events
              .filter((_, j) => j !== i)
              .map((q) => Math.hypot(...mapF(q.t, q.x, { ...p, ...VIEW }))),
          );
          expect(near).toBeGreaterThan(0.3);
          expect(near).toBeLessThan(0.85);
        });
      }
    }
  });
});
