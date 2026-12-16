// The spinning (Kerr) hole's numbers that the shader needs from outside. Lengths are in
// Schwarzschild radii of a still hole of the same mass, so M = 1/2. A spin is given either as
// a fraction of the most a hole can have (-1 .. 1, `spin`) or as the length a = spin / 2.
//
// Coordinates are the Kerr-Schild ones the shader marches in, spin axis y:
// g = eta + f l l, with eta = diag(-1, 1, 1, 1) and l = (1, lx, ly, lz) a light ray falling in.

export type Vec4 = [number, number, number, number];

/** The outer horizon's radius. */
export const horizon = (spin: number) => 0.5 * (1 + Math.sqrt(1 - spin * spin));

/**
 * The innermost stable circular orbit, where a disk of gas ends: 3 round a still hole, down to
 * the horizon for gas going the way of a hole spinning as fast as it can, and out to 4.5 for gas
 * going against it (spin < 0).
 */
export function isco(spin: number): number {
  const a = Math.min(1, Math.abs(spin));
  const z1 = 1 + Math.cbrt(1 - a * a) * (Math.cbrt(1 + a) + Math.cbrt(1 - a));
  const z2 = Math.sqrt(3 * a * a + z1 * z1);
  return 0.5 * (3 + z2 - Math.sign(spin) * Math.sqrt((3 - z1) * (3 + z1 + 2 * z2)));
}

/** The radius r of a point, and the metric's f and l there, for spin length a. */
export function fields(x: number, y: number, z: number, a: number) {
  const w = x * x + y * y + z * z - a * a;
  const r2 = 0.5 * (w + Math.sqrt(w * w + 4 * a * a * y * y));
  const r = Math.sqrt(r2);
  const A = r2 + a * a;
  const l: Vec4 = [1, (r * x + a * z) / A, y / r, (r * z - a * x) / A];
  return { r, f: (r2 * r) / (r2 * r2 + a * a * y * y), l };
}

/**
 * The frame of a camera hovering at distance dist, at height elev (radians) above the disk's
 * plane and rolled by roll, looking at the hole: its time leg and three space legs (forward,
 * right, up), orthonormal in the metric there and lowered, each as (t, x, y, z). A ray through
 * the screen at (u, v) then starts with momentum time + forward + u right + v up.
 */
export function frame(dist: number, elev: number, roll: number, a: number): Vec4[] {
  const ce = Math.cos(elev);
  const se = Math.sin(elev);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const x = [0, dist * se, -dist * ce];
  const right = [cr, sr * ce, sr * se];
  const up = [-sr, cr * ce, cr * se];
  const { r, f, l } = fields(x[0], x[1], x[2], a);
  // forward is down the Boyer-Lindquist radius, which is the same whichever way time runs:
  // the shader follows its rays in the hole run backwards
  const A = r * r + a * a;
  const tw = (a * r) / ((r * r - r + a * a) * A);
  const fw = [-((x[0] * r) / A - tw * x[2]), -x[1] / r, -((x[2] * r) / A + tw * x[0])];

  const lower = (u: Vec4): Vec4 => {
    const lu = l[0] * u[0] + l[1] * u[1] + l[2] * u[2] + l[3] * u[3];
    return [
      -u[0] + f * lu * l[0],
      u[1] + f * lu * l[1],
      u[2] + f * lu * l[2],
      u[3] + f * lu * l[3],
    ];
  };
  const dot = (u: Vec4, v: Vec4) => {
    const lv = lower(v);
    return u[0] * lv[0] + u[1] * lv[1] + u[2] * lv[2] + u[3] * lv[3];
  };
  const add = (u: Vec4, v: Vec4, k: number): Vec4 => [
    u[0] + k * v[0],
    u[1] + k * v[1],
    u[2] + k * v[2],
    u[3] + k * v[3],
  ];
  const scale = (u: Vec4, k: number): Vec4 => [u[0] * k, u[1] * k, u[2] * k, u[3] * k];

  // staying put is the time leg; the others are made orthogonal to it and to each other in turn
  const rest: Vec4 = [1, 0, 0, 0];
  const et = scale(rest, 1 / Math.sqrt(-dot(rest, rest)));
  const legs: Vec4[] = [et];
  for (const s of [fw, right, up]) {
    let v: Vec4 = [0, s[0], s[1], s[2]];
    v = add(v, et, dot(v, et));
    for (const e of legs.slice(1)) v = add(v, e, -dot(v, e));
    legs.push(scale(v, 1 / Math.sqrt(dot(v, v))));
  }
  return legs.map(lower);
}
