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

// Auto frame: keep the neighbourhood of the selected post at the same proportions every time.
// Take the K nearest posts (rank weighted) in null coordinates u = dt - dx, v = dt + dx. A boost
// scales u by e^eta and v by e^-eta, so equal spread needs eta = 1/2 ln(rms_v / rms_u). The
// product rms_u * rms_v is boost-invariant; a dilation s = sqrt(ru rv) / R then puts that
// typical neighbour at the same distance whichever post is selected.
const K = 5;
const R = 0.9;

export function autoFrame(events: readonly Event[], i: number): { eta: number; s: number } {
  const p = events[i];
  const nb = events
    .filter((_, j) => j !== i)
    .map((q) => ({
      u: q.t - p.t - (q.x - p.x),
      v: q.t - p.t + (q.x - p.x),
      d: Math.hypot(q.t - p.t, q.x - p.x),
    }))
    .sort((a, b) => a.d - b.d)
    .slice(0, K);
  let su = 0;
  let sv = 0;
  let sw = 0;
  nb.forEach((n, r) => {
    const w = 1 / (r + 1);
    su += w * n.u * n.u;
    sv += w * n.v * n.v;
    sw += w;
  });
  if (sw === 0) return { eta: 0, s: 4 };
  const ru = Math.sqrt(su / sw) + 1e-3;
  const rv = Math.sqrt(sv / sw) + 1e-3;
  return {
    eta: Math.max(-1.6, Math.min(1.6, 0.5 * Math.log(rv / ru))),
    s: Math.max(0.8, Math.min(14, Math.sqrt(ru * rv) / R)),
  };
}
