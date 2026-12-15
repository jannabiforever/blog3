// Where posts sit in spacetime, shared by the home diagram and the mini diagram on a post page.
// t is the post's date (in months), x a fixed scatter so neighbours don't stack on one line.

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

const T0 = Date.UTC(2026, 0, 1);
const XS = [-0.9, 0.6, -0.3, 1.1, -1.2, 0.25, 0.85, -0.6];
export const H2 = Math.PI / 2;

/** Positions for one universe's posts, given oldest first. */
export function place(dates: readonly string[], universeIndex: number): Event[] {
  return dates.map((d, n) => {
    const [y, m, day] = d.split("-").map(Number);
    return {
      t: (Date.UTC(y, m - 1, day) - T0) / 864e5 / 30,
      x: XS[(n * 3 + universeIndex) % XS.length] * 1.6,
    };
  });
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
