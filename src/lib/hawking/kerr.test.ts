import { describe, expect, it } from "vitest";
import { fields, frame, horizon, isco, type Vec4 } from "./kerr";

describe("kerr hole", () => {
  it("horizon shrinks from 1 to a half as the hole spins up", () => {
    expect(horizon(0)).toBe(1);
    expect(horizon(1)).toBe(0.5);
    expect(horizon(0.9)).toBeCloseTo(0.5 * (1 + Math.sqrt(0.19)), 12);
  });

  it("the disk's inner edge matches the known orbits", () => {
    // 6M, M and 9M for spin 0, 1 and -1; 2.3209M for 0.9 (Bardeen, Press & Teukolsky 1972)
    expect(isco(0)).toBeCloseTo(3, 12);
    expect(isco(1)).toBeCloseTo(0.5, 12);
    expect(isco(-1)).toBeCloseTo(4.5, 12);
    expect(isco(0.9)).toBeCloseTo(0.5 * 2.3209, 4);
    for (let s = -0.9; s < 0.95; s += 0.1) expect(isco(s + 0.05)).toBeLessThan(isco(s));
  });

  it("the still hole's fields are the Schwarzschild ones", () => {
    const { r, f, l } = fields(3, -4, 12, 0);
    expect(r).toBeCloseTo(13, 12);
    expect(f).toBeCloseTo(1 / 13, 12);
    expect(l).toEqual([1, 3 / 13, -4 / 13, 12 / 13]);
  });

  // the inverse metric is eta - f l l with l raised, so lowered legs can be checked directly
  const inner = (u: Vec4, v: Vec4, f: number, l: Vec4) => {
    const up: Vec4 = [-l[0], l[1], l[2], l[3]];
    const lu = up[0] * u[0] + up[1] * u[1] + up[2] * u[2] + up[3] * u[3];
    const lv = up[0] * v[0] + up[1] * v[1] + up[2] * v[2] + up[3] * v[3];
    return -u[0] * v[0] + u[1] * v[1] + u[2] * v[2] + u[3] * v[3] - f * lu * lv;
  };

  for (const [dist, elev, roll, a] of [
    [50, 0.16, -0.24, 0],
    [50, 0.36, 0.2, -0.45],
    [3, 0.08, 0.06, -0.49],
    [3, 0.6, -0.5, 0.3],
  ]) {
    it(`camera frame at ${dist}, spin length ${a}: orthonormal`, () => {
      const legs = frame(dist, elev, roll, a);
      const { f, l } = fields(0, dist * Math.sin(elev), -dist * Math.cos(elev), a);
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++)
          expect(inner(legs[i], legs[j], f, l)).toBeCloseTo(i === j ? (i ? 1 : -1) : 0, 10);
    });
  }

  it("the camera looks straight at a still hole", () => {
    const [dist, elev] = [20, 0.4];
    const fw = frame(dist, elev, 0.3, 0)[1];
    const x = [0, dist * Math.sin(elev), -dist * Math.cos(elev)];
    // the lowered forward leg's space part runs along the line to the hole, pointing in
    expect(fw[1] * x[1] - fw[2] * x[0]).toBeCloseTo(0, 12);
    expect(fw[2] * x[2] - fw[3] * x[1]).toBeCloseTo(0, 12);
    expect(fw[1] * x[0] + fw[2] * x[1] + fw[3] * x[2]).toBeLessThan(0);
  });

  it("far from the hole the frame is the flat one", () => {
    const legs = frame(1e7, 0, 0, 0.3);
    const flat = [
      [-1, 0, 0, 0],
      [0, 0, 0, 1],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
    ];
    legs.forEach((leg, i) => leg.forEach((c, j) => expect(c).toBeCloseTo(flat[i][j], 6)));
  });
});
