// The Hawking view shows one universe at a time: a black hole, and that universe's posts on a
// single curve that winds out of it. The selected post sits at the curve's focus; each older post
// is one step further out, each newer one a step further in, crowding towards the horizon the
// way anything falling in appears to from outside. Scrolling through the posts slides them all
// along the curve.

export interface Geometry {
  portrait: boolean;
  /** the hole on screen */
  cx: number;
  cy: number;
  /** the shadow's radius */
  shadow: number;
  /** where the curve ends, just outside the shadow */
  horizon: number;
  /** how far past the horizon the selected post sits */
  reach: number;
  /** growth of that distance per step, outwards and inwards */
  kOut: number;
  kIn: number;
  /** stretch along each screen axis, to use the long side */
  sx: number;
  sy: number;
  /** angle (screen, clockwise from +x) of the selected post */
  focus: number;
  /** landscape: the turn per step. portrait: how far the focus is from where the curve runs off to */
  turn: number;
  /** extra room, in px, between the selected post and the older ones: for a tall label under it */
  gap: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const RAD = Math.PI / 180;

export function geometry(w: number, h: number): Geometry {
  const portrait = h > w * 1.1;
  if (portrait) {
    const shadow = clamp(w * 0.105, 32, 56);
    return {
      portrait,
      cx: w / 2,
      cy: Math.max(shadow * 4.2, h * 0.3),
      shadow,
      horizon: shadow * 1.12,
      reach: shadow * 2.5,
      kOut: 0.47,
      kIn: 0.6,
      sx: 1,
      sy: 1,
      focus: 106 * RAD,
      turn: 30 * RAD,
      gap: 0,
    };
  }
  const shadow = clamp(Math.min(w, h) * 0.085, 38, 92);
  return {
    portrait,
    cx: w / 2,
    cy: h * 0.46,
    shadow,
    horizon: shadow * 1.12,
    reach: shadow * 2.25,
    kOut: 0.25,
    kIn: 0.6,
    sx: Math.pow(clamp(w / h, 1, 1.7), 0.72),
    sy: 1,
    focus: 22 * RAD,
    turn: 56 * RAD,
    gap: 0,
  };
}

export interface Spot {
  x: number;
  y: number;
  /** distance past the horizon over the selected post's: 1 at the focus, 0 at the horizon */
  near: number;
}

/**
 * Where the post `j` steps older than the selected one sits (negative: newer, further in).
 * A wide screen winds the curve round the hole at a steady turn per step. A tall one has room
 * only below the hole, so there the curve runs down and off, and turns round the hole only
 * close in, as an orbit that is falling in does.
 */
export function spot(j: number, g: Geometry): Spot {
  const near = Math.exp((j >= 0 ? g.kOut : g.kIn) * j);
  const rho = g.horizon + g.reach * near + g.gap * clamp(j, 0, 1);
  const a = g.portrait
    ? g.focus - g.turn + g.turn * Math.exp(-g.kOut * 1.1 * j)
    : g.focus + g.turn * j;
  return { x: g.cx + rho * Math.cos(a) * g.sx, y: g.cy + rho * Math.sin(a) * g.sy, near };
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Disc {
  x: number;
  y: number;
  r: number;
}

export interface Placed extends Box {
  /** the label's anchor, as an offset from its dot */
  ox: number;
  oy: number;
  /** which point of the label box sits on the anchor (0 = left/top, 1 = right/bottom) */
  ax: number;
  ay: number;
}

const overlap = (a: Box, b: Box, pad = 0) =>
  a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;

function touches(b: Box, c: Disc): boolean {
  const px = clamp(c.x, b.x, b.x + b.w);
  const py = clamp(c.y, b.y, b.y + b.h);
  return (px - c.x) ** 2 + (py - c.y) ** 2 < c.r * c.r;
}

// candidate places for a label around its dot: direction, and the box point that goes there
const SIDES: readonly [number, number, number, number][] = [
  [1, 0, 0, 0.5],
  [-1, 0, 1, 0.5],
  [0, 1, 0.5, 0],
  [0, -1, 0.5, 1],
  [0.7, 0.7, 0, 0],
  [0.7, -0.7, 0, 1],
  [-0.7, 0.7, 1, 0],
  [-0.7, -0.7, 1, 1],
];

/**
 * Greedy label placement. `items` come most important first; each takes the first place around
 * its dot (the side facing away from the hole is tried first, with a liking for beside over
 * above or below) that stays inside `bounds` and off the `keepOut` boxes, the `discs`, the
 * other dots and the labels already placed. An item that fits nowhere gets null.
 */
export function placeLabels(
  items: readonly { x: number; y: number; w: number; h: number }[],
  bounds: Box,
  keepOut: readonly Box[],
  discs: readonly Disc[],
  hole: { x: number; y: number },
  gap = 13,
): (Placed | null)[] {
  const taken: Box[] = [];
  return items.map((it, n) => {
    const ux = it.x - hole.x;
    const uy = it.y - hole.y;
    const ul = Math.hypot(ux, uy) || 1;
    const order = [...SIDES].sort(
      (a, b) =>
        (b[0] * ux + b[1] * uy) / ul +
        (b[1] === 0 ? 0.35 : 0) -
        ((a[0] * ux + a[1] * uy) / ul + (a[1] === 0 ? 0.35 : 0)),
    );
    for (const [dx, dy, ax, ay] of order) {
      const ox = dx * gap;
      const oy = dy * gap;
      const box = { x: it.x + ox - ax * it.w, y: it.y + oy - ay * it.h, w: it.w, h: it.h };
      if (
        box.x < bounds.x ||
        box.y < bounds.y ||
        box.x + box.w > bounds.x + bounds.w ||
        box.y + box.h > bounds.y + bounds.h
      )
        continue;
      if (keepOut.some((k) => overlap(box, k))) continue;
      if (discs.some((c) => touches(box, c))) continue;
      if (items.some((o, m) => m !== n && touches(box, { x: o.x, y: o.y, r: 9 }))) continue;
      if (taken.some((t) => overlap(box, t, 6))) continue;
      taken.push(box);
      return { ...box, ox, oy, ax, ay };
    }
    return null;
  });
}
