// Where posts sit in spacetime, shared by the home diagram and the mini diagram on a post page.
// Only the order of posts counts: the n-th post of a universe sits at t = n, however long the
// gap before it was, so posts written the same day never pile up. x walks a golden-ratio
// sequence, which keeps neighbours in t apart in x as well.

export interface Event {
  t: number;
  x: number;
}

export interface Frame {
  t: number;
  x: number;
  /** rapidity of the boost */
  eta: number;
  /** length scale before the arctan (a dilation) */
  s: number;
}

const PHI = (Math.sqrt(5) - 1) / 2;
const HALF_WIDTH = 1.9;
export const H2 = Math.PI / 2;

/** Positions for one universe's posts, oldest first. Adding a newer post moves none of them. */
export function place(count: number, universeIndex: number): Event[] {
  return Array.from({ length: count }, (_, n) => ({
    t: n,
    x: (((n * PHI + universeIndex / 4) % 1) * 2 - 1) * HALF_WIDTH,
  }));
}

/** Penrose coordinates (X, T), each in [-pi/2, pi/2], of an event seen from frame F. */
export function mapF(t: number, x: number, F: Frame): [number, number] {
  const dt = (t - F.t) / F.s;
  const dx = (x - F.x) / F.s;
  const U = Math.atan(Math.exp(F.eta) * (dt - dx));
  const V = Math.atan(Math.exp(-F.eta) * (dt + dx));
  return [(V - U) / 2, (V + U) / 2];
}

// Posts sit on an even lattice, so one view fits every post: no boost, and a scale that puts
// the nearest neighbours (about 1 to 1.5 away) well inside the diamond.
export const VIEW = { eta: 0, s: 2.4 } as const;
