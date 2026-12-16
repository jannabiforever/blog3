import { describe, expect, it } from "vitest";
import { geometry, placeLabels, spot, type Box } from "./layout";

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("hawking curve", () => {
  for (const [name, w, h] of [
    ["wide", 1440, 900],
    ["tall", 390, 844],
  ] as const) {
    const g = geometry(w, h);
    const from = (j: number) => {
      const s = spot(j, g);
      return Math.hypot((s.x - g.cx) / g.sx, (s.y - g.cy) / g.sy);
    };

    it(`${name}: older posts sit further out, newer ones crowd the horizon`, () => {
      for (let j = -6; j < 8; j++) expect(from(j + 1)).toBeGreaterThan(from(j));
      expect(from(-30)).toBeGreaterThan(g.shadow);
      expect(from(-30)).toBeCloseTo(g.horizon, 3);
      expect(spot(0, g).near).toBe(1);
    });

    it(`${name}: the selected post and the next older one are on screen`, () => {
      for (const j of [0, 1]) {
        const s = spot(j, g);
        expect(s.x).toBeGreaterThan(0);
        expect(s.x).toBeLessThan(w);
        expect(s.y).toBeGreaterThan(0);
        expect(s.y).toBeLessThan(h);
      }
    });
  }

  it("a tall screen keeps the hole in its upper part", () => {
    const g = geometry(390, 844);
    expect(g.portrait).toBe(true);
    expect(g.cy).toBeLessThan(844 / 2);
    expect(spot(0, g).y).toBeGreaterThan(g.cy);
  });
});

describe("hawking labels", () => {
  const bounds = { x: 0, y: 0, w: 400, h: 300 };
  const hole = { x: 200, y: 150 };

  it("hangs a label on the side facing away from the hole", () => {
    const [right, left] = placeLabels(
      [
        { x: 300, y: 150, w: 80, h: 30 },
        { x: 100, y: 150, w: 80, h: 30 },
      ],
      bounds,
      [],
      [],
      hole,
    );
    expect(right!.x).toBeGreaterThan(300);
    expect(left!.x + left!.w).toBeLessThan(100);
  });

  it("keeps labels on screen, off each other and off what must stay clear", () => {
    const dots = [
      { x: 370, y: 40, w: 90, h: 30 },
      { x: 360, y: 60, w: 90, h: 30 },
      { x: 30, y: 280, w: 90, h: 30 },
      { x: 210, y: 215, w: 90, h: 30 },
    ];
    const keep = [{ x: 0, y: 0, w: 120, h: 60 }];
    const disc = { x: 200, y: 150, r: 60 };
    const placed = placeLabels(dots, bounds, keep, [disc], hole);
    const boxes = placed.filter((p) => p !== null);
    expect(boxes.length).toBeGreaterThanOrEqual(3);
    for (const b of boxes) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(400);
      expect(b.y + b.h).toBeLessThanOrEqual(300);
      expect(overlap(b, keep[0])).toBe(false);
      // the box's nearest point to the disc's centre is outside it
      const px = Math.max(b.x, Math.min(disc.x, b.x + b.w));
      const py = Math.max(b.y, Math.min(disc.y, b.y + b.h));
      expect(Math.hypot(px - disc.x, py - disc.y)).toBeGreaterThanOrEqual(disc.r);
    }
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) expect(overlap(boxes[i], boxes[j])).toBe(false);
  });

  it("gives up on a label that fits nowhere", () => {
    const [none] = placeLabels([{ x: 200, y: 150, w: 500, h: 30 }], bounds, [], [], hole);
    expect(none).toBeNull();
  });
});
