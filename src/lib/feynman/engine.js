/* eslint-disable-next-line @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- canvas drawing code, kept untyped like the Penrose engine.
//
// The Feynman view of the home page, drawn in pencil on recycled paper. One universe is shown at
// a time, as a single particle line (a strand) running forward in time; its posts are vertices
// that each send a photon out to where the title is written (see layout.ts). Picking another
// universe pops a boson out of the strand at the selected post; the view zooms in on it, it
// reaches far out with the camera riding its head, branching on the way, and attaches to the
// other universe's strand, whose posts are then written out from where it landed.
//
// Landscape screens run time left to right, portrait ones bottom to top. Nothing moves once the
// drawing is done, so the loop stops and only input repaints.

import { nearest, strand } from "./layout";

const FONT = '"Pretendard", system-ui, sans-serif';
const GRAPHITE = "48,46,52";
// a red pencil marks the selected post
const RED = "190,70,40";
const LINES = 4;
// px, for the pencil's own unsteadiness
const WOBBLE = 0.55;
// the close-up while riding a gluon
const CLOSE = 2.3;
// travel phases, in seconds: a boson pops out of the strand, the view zooms in on it, rides
// it as it reaches out, then lands and zooms out
const POP = 0.3;
const ZOOM_IN = 0.45;
const RIDE = 1.15;
const LAND = 0.8;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (f) => (f <= 0 ? 0 : f >= 1 ? 1 : f * f * (3 - 2 * f));
const mix = (a, b, f) => a + (b - a) * f;

/**
 * @param {object} o
 * @param {HTMLCanvasElement} o.canvas
 * @param {HTMLCanvasElement} o.paper drawn once per size, under the canvas
 * @param {HTMLElement} o.stage the full-size element around the canvas: it takes the input and sets the size
 * @param {{ slug: string, title: string, titleEn?: string, date: string, lines: number[] }[]} o.posts oldest first; lines are 0..3
 * @param {(lang: "ko" | "en") => string[]} o.names the universes' names
 * @param {"ko" | "en"} o.lang
 * @param {string | null} o.select slug to start on (the newest post when null)
 * @param {number} [o.delay] seconds before the pencil starts (the paper is laid down first)
 * @param {(slug: string) => void} o.onOpen
 * @param {(line: number) => void} o.onUniverse the strand shown changed
 * @param {(text: string) => void} o.onLive
 */
export function createFeynman(o) {
  const cv = o.canvas;
  const stage = o.stage;
  const main = cv.getContext("2d");
  const inkCv = document.createElement("canvas");
  const ink = inkCv.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const posts = o.posts;
  const all = posts.map((p) => p.lines);
  let lang = o.lang;
  let names = o.names(lang);
  const titleOf = (p) => (lang === "en" && p.titleEn) || p.title;

  let W = 0;
  let H = 0;
  let d = 1;
  let portrait = false;
  let reachOut = 70; // photon length
  let span = 0; // room along the time axis on screen
  let grain = null;

  // the strand on screen, and during a trip the one being travelled to
  let here = null;
  let there = null;
  let trip = null;
  let trail = null; // the gluon of the last trip, kept where it attached
  // the camera: the world point at the screen's anchor, and the zoom
  const cam = { x: 0, y: 0, z: 1 };
  let slide = null; // an eased pan along the strand

  // --- time -----------------------------------------------------------------------
  const t0 = performance.now();
  const delay = o.delay ?? 0;
  const clock = () => (performance.now() - t0) / 1000 - delay;
  let selBorn = -1e6;

  // --- the camera -----------------------------------------------------------------
  // world: time along +x, the title side along +y. Portrait turns it so time runs up the screen
  // and titles hang to the right.
  const anchor = () => (portrait ? [W * 0.3, H * 0.5] : [W * 0.5, H * 0.5]);
  function toScreen(x, y, c = cam) {
    const [ax, ay] = anchor();
    const dx = (x - c.x) * c.z;
    const dy = (y - c.y) * c.z;
    return portrait ? [ax + dy, ay - dx] : [ax + dx, ay + dy];
  }
  function useCamera(c = cam) {
    const [ax, ay] = anchor();
    const z = c.z * d;
    if (portrait) {
      // screen = (ax + (y - cy) z, ay - (x - cx) z)
      ink.setTransform(0, -z, z, 0, d * ax - z * c.y, d * ay + z * c.x);
    } else {
      ink.setTransform(z, 0, 0, z, d * ax - z * c.x, d * ay - z * c.y);
    }
  }

  // --- layout ---------------------------------------------------------------------
  function resize() {
    const r = stage.getBoundingClientRect();
    W = Math.max(1, r.width);
    H = Math.max(1, r.height);
    d = Math.min(2, devicePixelRatio || 1);
    for (const c of [cv, inkCv]) {
      c.width = Math.round(W * d);
      c.height = Math.round(H * d);
    }
    cv.style.width = `${W}px`;
    cv.style.height = `${H}px`;
    paintPaper();
    portrait = H > W * 1.1;
    span = portrait ? H - 170 : W - 200;
    reachOut = portrait ? 34 : Math.min(84, Math.max(56, H * 0.09));
    const line = here?.line;
    const cur = here?.cur ?? -1;
    if (line !== undefined) {
      here = makeStrand(line, here.lineAt, here.postsAt, here.s0, cur, [0, 0], here.first);
      settle(true);
    }
    trip = null;
    there = null;
    trail = null;
    bubble = null;
    makeGrain();
  }

  function makeStrand(line, lineAt, postsAt, s0, cur, origin = [0, 0], first = -1) {
    const items = strand(all, line, !portrait, first);
    const n = items.length;
    // as much room as the screen gives each post along the strand, within reason
    const S = { line, items, lineAt, postsAt, s0, cur, origin, first, step: stepFor(n), n };
    build(S);
    return S;
  }

  // where on the strand the camera rests: the whole strand if it fits, else the selected post
  function rest(S, c = S.cur) {
    const len = (S.n + 1) * S.step;
    const x =
      len <= span
        ? len / 2
        : clamp(c >= 0 ? S.items[c].s * S.step : len, span / 2 - 40, len - span / 2 + 40);
    return { x: S.origin[0] + x, y: S.origin[1], z: 1 };
  }
  function panRange(S) {
    const len = (S.n + 1) * S.step;
    if (len <= span) return [S.origin[0] + len / 2, S.origin[0] + len / 2];
    return [S.origin[0] + span / 2 - 40, S.origin[0] + len - span / 2 + 40];
  }
  /** where the camera may be dragged: along the strand, and over the gluon it was reached by */
  function bounds(S) {
    const [lo, hi] = panRange(S);
    const x = [lo, hi];
    const y = [S.origin[1], S.origin[1]];
    if (trail) {
      const [x0, y0, x1, y1] = trail.box;
      x[0] = Math.min(x[0], x0);
      x[1] = Math.max(x[1], x1);
      y[0] = Math.min(y[0], y0);
      y[1] = Math.max(y[1], y1);
    }
    return { x, y };
  }
  function settle(now) {
    const r = rest(here);
    if (now) Object.assign(cam, r);
    else slide = { from: cam.x, to: r.x, fromY: cam.y, toY: r.y, at: clock() };
  }

  // --- the pencil -----------------------------------------------------------------
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * One pencil stroke along a polyline, drawn as two slightly different passes (a hand never
   * retraces a line exactly). `from`..`to` is when it is drawn, in seconds.
   */
  function stroke(pts, seed, from, to, { width = 1.4, alpha = 0.7, color = GRAPHITE } = {}) {
    const R = rng(seed);
    const passes = [0, 1].map((k) => {
      const f1 = 0.02 + R() * 0.03;
      const f2 = 0.11 + R() * 0.08;
      const p1 = R() * 6.28;
      const p2 = R() * 6.28;
      const lift = (R() - 0.5) * 0.9 * k;
      const out = new Float32Array(pts.length * 2);
      const cum = new Float32Array(pts.length);
      let L = 0;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)];
        const b = pts[Math.min(pts.length - 1, i + 1)];
        let nx = -(b[1] - a[1]);
        let ny = b[0] - a[0];
        const nl = Math.hypot(nx, ny) || 1;
        nx /= nl;
        ny /= nl;
        if (i > 0) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        cum[i] = L;
        const w =
          WOBBLE * (Math.sin(L * f1 + p1) + 0.45 * Math.sin(L * f2 + p2)) +
          lift +
          (R() - 0.5) * 0.3;
        out[i * 2] = pts[i][0] + nx * w;
        out[i * 2 + 1] = pts[i][1] + ny * w;
      }
      return { out, cum, L, width: k ? width * 0.62 : width, alpha: k ? alpha * 0.7 : alpha };
    });
    return { passes, from, to, color };
  }

  /** draw a stroke as far as time T has got it, or as far as `upto` (0..1) when given */
  function drawStroke(s, T, upto) {
    const f =
      upto ?? (s.to <= s.from ? (T >= s.to ? 1 : 0) : clamp((T - s.from) / (s.to - s.from), 0, 1));
    if (f <= 0) return null;
    const e = upto === undefined ? ease(f) : f;
    let head = null;
    for (const p of s.passes) {
      const stop = p.L * e;
      ink.beginPath();
      ink.moveTo(p.out[0], p.out[1]);
      let hx = p.out[0];
      let hy = p.out[1];
      for (let i = 1; i < p.cum.length; i++) {
        if (p.cum[i] <= stop) {
          hx = p.out[i * 2];
          hy = p.out[i * 2 + 1];
          ink.lineTo(hx, hy);
          continue;
        }
        const seg = p.cum[i] - p.cum[i - 1] || 1;
        const u = (stop - p.cum[i - 1]) / seg;
        hx = p.out[i * 2 - 2] + (p.out[i * 2] - p.out[i * 2 - 2]) * u;
        hy = p.out[i * 2 - 1] + (p.out[i * 2 + 1] - p.out[i * 2 - 1]) * u;
        ink.lineTo(hx, hy);
        break;
      }
      ink.strokeStyle = `rgba(${s.color},${p.alpha})`;
      ink.lineWidth = p.width;
      ink.stroke();
      // the lead presses a little harder where it is right now
      if (e < 1) {
        ink.fillStyle = `rgba(${s.color},${p.alpha})`;
        ink.beginPath();
        ink.arc(hx, hy, p.width * 0.9, 0, 6.283);
        ink.fill();
      }
      head ??= [hx, hy];
    }
    return head;
  }

  const segment = (a, b, every = 3) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(2, Math.ceil(L / every));
    return Array.from({ length: n + 1 }, (_, i) => [
      a[0] + ((b[0] - a[0]) * i) / n,
      a[1] + ((b[1] - a[1]) * i) / n,
    ]);
  };

  /** a photon: a sine wave from a to b with whole half-waves, so it starts and ends on its points */
  function wave(a, b) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L;
    const ny = dx / L;
    const half = Math.max(2, Math.round(L / 7.5));
    const amp = Math.min(3.6, L / 10);
    const n = Math.ceil(L / 1.4);
    return Array.from({ length: n + 1 }, (_, i) => {
      const u = i / n;
      const w = Math.sin(Math.PI * half * u) * amp;
      return [a[0] + dx * u + nx * w, a[1] + dy * u + ny * w];
    });
  }

  /** a gluon: a coil of little loops from a to b */
  function coil(a, b, r = 3.4, pitch = 8) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L = Math.hypot(dx, dy) || 1;
    const tx = dx / L;
    const ty = dy / L;
    const loops = Math.max(2, Math.round(L / pitch));
    const n = loops * 18;
    return Array.from({ length: n + 1 }, (_, i) => {
      const u = i / n;
      const ph = 6.2832 * loops * u;
      // fades into a straight start and end so it meets its vertex cleanly
      const k = Math.min(1, u * loops, (1 - u) * loops);
      const along = u * L - Math.sin(ph) * r * k;
      const across = (1 - Math.cos(ph)) * r * k * 0.9;
      return [a[0] + tx * along - ty * across, a[1] + ty * along + tx * across];
    });
  }

  /** a loop drawn around the selected vertex, a bit more than once round, as one would by hand */
  function loop(c, r, seed) {
    const R = rng(seed);
    const a0 = R() * 6.28;
    const n = 64;
    return Array.from({ length: n + 1 }, (_, i) => {
      const a = a0 + (i / n) * 6.283 * 1.12;
      const rr = r * (1 + 0.08 * Math.sin(a * 2 + a0) + (i / n) * 0.12);
      return [c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr * 0.92];
    });
  }

  // --- a strand, in the order the pencil writes it ----------------------------------
  function build(S) {
    const [ox, oy] = S.origin;
    const P = (s, y = 0) => [ox + s * S.step, oy + y];
    const n = S.n;
    const dur = clamp(0.5 + 0.13 * n, 0.8, 1.8);
    // the pencil spreads out from s0 along the strand
    const when = (s, born) => born + (Math.abs(s - S.s0) / (n + 1)) * dur;
    S.when = (s) => when(s, S.postsAt);
    S.strokes = [];
    S.marks = [];
    const a = -0.3;
    const b = n + 1.3;
    const lineFrom = (s) => (S.lineAt === null ? -1e6 : when(s, S.lineAt));
    // the strand itself, from s0 out to both ends
    if (S.s0 > a)
      S.strokes.push(stroke(segment(P(S.s0), P(a)), 11 + S.line * 7, lineFrom(S.s0), lineFrom(a)));
    if (S.s0 < b)
      S.strokes.push(stroke(segment(P(S.s0), P(b)), 19 + S.line * 7, lineFrom(S.s0), lineFrom(b)));
    // an arrow halfway between neighbouring vertices
    for (let i = 0; i <= n; i++) {
      const m = i + 0.5;
      const [x, y] = P(m);
      const t = lineFrom(m);
      S.strokes.push(
        stroke(
          [
            [x - 4, y - 4.5],
            [x + 4, y],
            [x - 4, y + 4.5],
          ],
          7 + S.line * 31 + i * 13,
          t,
          t + 0.12,
          { width: 1.1 },
        ),
      );
    }
    S.items.forEach((it, i) => {
      const v = P(it.s);
      const end = P(it.s, it.side * reachOut);
      const t = S.when(it.s) + 0.05;
      S.strokes.push(
        stroke(wave(v, end), 1000 + it.post * 17 + S.line, t, t + 0.3, { width: 1.05 }),
      );
      S.marks.push({ c: v, r: 2.4, at: t, item: -1 });
      S.marks.push({ c: end, r: 3.3, at: t + 0.3, item: i });
      it.v = v;
      it.end = end;
      it.done = t + 0.3;
    });
    placeLabels(S);
  }

  // --- labels ---------------------------------------------------------------------
  const TITLE = `500 13px ${FONT}`;
  const DATE = `400 10.5px ${FONT}`;

  /** a title broken into rows no wider than max (in the title font, which must be set) */
  function wrap(text, max) {
    const rows = [];
    let row = "";
    for (const word of text.split(" ")) {
      const next = row ? `${row} ${word}` : word;
      if (row && ink.measureText(next).width > max) {
        rows.push(row);
        row = word;
      } else row = next;
    }
    rows.push(row);
    return rows;
  }

  // Titles sit just past their photon, in screen orientation (offsets from the photon's end).
  // Neighbours on one side are two steps apart, so a title may be nearly that wide.
  function placeLabels(S) {
    S.labels = S.items.map((it, i) => {
      ink.font = TITLE;
      const rows = wrap(titleOf(posts[it.post]), portrait ? W * 0.6 : S.step * 2 - 28);
      const tw = Math.max(...rows.map((r) => ink.measureText(r).width));
      ink.font = DATE;
      const w = Math.max(tw, ink.measureText(posts[it.post].date).width);
      const h = rows.length * 17 + 12;
      const dx = portrait ? 10 : -w / 2;
      const dy = portrait ? -h / 2 : it.side < 0 ? -9 - h : 9;
      return { i, rows, w, h, dx, dy };
    });
  }

  function drawLabels(S, T) {
    const z = cam.z;
    for (const b of S.labels) {
      const it = S.items[b.i];
      const f = clamp((T - it.done - 0.02) / 0.4, 0, 1);
      if (f <= 0) continue;
      const sel = b.i === S.cur;
      const [sx, sy] = toScreen(...it.end);
      ink.save();
      ink.setTransform(z * d, 0, 0, z * d, sx * d, sy * d);
      // the strand stops short of the words, as it would around handwriting
      ink.globalCompositeOperation = "destination-out";
      ink.fillStyle = "rgba(0,0,0,.92)";
      ink.fillRect(b.dx - 5, b.dy - 3, (b.w + 10) * f, b.h + 4);
      ink.globalCompositeOperation = "source-over";
      // written left to right
      ink.beginPath();
      ink.rect(b.dx - 2, b.dy - 4, (b.w + 6) * f, b.h + 8);
      ink.clip();
      ink.textBaseline = "top";
      ink.font = TITLE;
      ink.fillStyle = sel ? "rgba(26,24,30,.95)" : "rgba(48,46,52,.74)";
      b.rows.forEach((r, k) => ink.fillText(r, b.dx, b.dy + k * 17));
      ink.font = DATE;
      ink.fillStyle = sel ? `rgba(${RED},.9)` : "rgba(70,66,70,.55)";
      ink.fillText(posts[it.post].date, b.dx, b.dy + b.rows.length * 17);
      ink.restore();
    }
  }

  /** the strand's own name at its start */
  function drawNames(S, T) {
    const z = cam.z;
    ink.save();
    ink.textBaseline = "middle";
    const f = clamp((T - (S.lineAt ?? -1e6)) / 0.35, 0, 1);
    if (f > 0) {
      const [sx, sy] = toScreen(S.origin[0] - 0.3 * S.step, S.origin[1]);
      ink.setTransform(z * d, 0, 0, z * d, sx * d, sy * d);
      ink.font = `600 14px ${FONT}`;
      const w = ink.measureText(names[S.line]).width;
      ink.globalAlpha = f;
      ink.fillStyle = "rgba(40,38,44,.82)";
      // on a phone the topic buttons below already name it
      if (!portrait) ink.fillText(names[S.line], -w - 14, 0);
    }
    ink.restore();
  }

  function drawStrand(S, T) {
    useCamera();
    for (const s of S.strokes) drawStroke(s, T);
    for (const m of S.marks) {
      if (T < m.at) continue;
      const sel = m.item >= 0 && m.item === S.cur;
      ink.fillStyle = sel ? `rgba(${RED},.95)` : `rgba(${GRAPHITE},.8)`;
      ink.beginPath();
      ink.arc(m.c[0], m.c[1], m.r, 0, 6.283);
      ink.fill();
    }
    if (S.cur >= 0 && S === here && !trip) {
      const it = S.items[S.cur];
      const from = Math.max(it.done, selBorn);
      drawStroke(
        stroke(loop(it.end, 11, 7 + it.post), 5 + it.post, from, from + 0.3, {
          color: RED,
          width: 1.3,
          alpha: 0.8,
        }),
        T,
      );
    }
  }

  // --- recycled paper ---------------------------------------------------------------
  // A warm grey sheet, blotchy where the pulp settled unevenly, with fine grain, dark specks and
  // short fibres left over from what it was made of. Seeded, so a resize gives the same sheet.
  function paintPaper() {
    const pc = o.paper;
    pc.width = cv.width;
    pc.height = cv.height;
    pc.style.width = `${W}px`;
    pc.style.height = `${H}px`;
    const p = pc.getContext("2d");
    const R = rng(1987);
    p.setTransform(d, 0, 0, d, 0, 0);
    p.fillStyle = "#e6e0d2";
    p.fillRect(0, 0, W, H);
    // blotches: a few octaves of noise, each blown up and smoothed
    for (const [cells, a] of [
      [14, 0.06],
      [48, 0.05],
      [160, 0.05],
    ]) {
      const nw = cells;
      const nh = Math.max(2, Math.round((cells * H) / W));
      const n = document.createElement("canvas");
      n.width = nw;
      n.height = nh;
      const nx = n.getContext("2d");
      const im = nx.createImageData(nw, nh);
      for (let i = 0; i < im.data.length; i += 4) {
        const dark = R() < 0.5;
        im.data[i] = dark ? 90 : 255;
        im.data[i + 1] = dark ? 82 : 252;
        im.data[i + 2] = dark ? 70 : 240;
        im.data[i + 3] = Math.round(R() * 255);
      }
      nx.putImageData(im, 0, 0);
      p.globalAlpha = a;
      p.imageSmoothingEnabled = true;
      p.drawImage(n, 0, 0, W, H);
    }
    p.globalAlpha = 1;
    // grain, one per device pixel
    const g = document.createElement("canvas");
    g.width = g.height = 160;
    const gx = g.getContext("2d");
    const gi = gx.createImageData(160, 160);
    for (let i = 0; i < gi.data.length; i += 4) {
      const v = R() < 0.5 ? 60 : 255;
      gi.data[i] = gi.data[i + 1] = gi.data[i + 2] = v;
      gi.data[i + 3] = Math.round(R() * 34);
    }
    gx.putImageData(gi, 0, 0);
    const pat = p.createPattern(g, "repeat");
    pat.setTransform(new DOMMatrix().scale(1 / d));
    p.fillStyle = pat;
    p.fillRect(0, 0, W, H);
    // specks
    const specks = Math.round((W * H) / 1800);
    for (let i = 0; i < specks; i++) {
      const tone = R();
      p.fillStyle =
        tone < 0.7 ? `rgba(70,62,54,${0.12 + R() * 0.35})` : `rgba(120,96,70,${0.1 + R() * 0.25})`;
      p.beginPath();
      p.arc(R() * W, R() * H, 0.25 + R() * R() * 1.1, 0, 6.283);
      p.fill();
    }
    // fibres: short bent strands, mostly grey-brown, a few faded blue or red
    const fibres = Math.round((W * H) / 5200);
    p.lineCap = "round";
    for (let i = 0; i < fibres; i++) {
      const x = R() * W;
      const y = R() * H;
      const a = R() * 6.283;
      const L = 3 + R() * 11;
      const bend = (R() - 0.5) * 6;
      const c = R();
      p.strokeStyle =
        c < 0.82
          ? `rgba(96,86,74,${0.1 + R() * 0.2})`
          : c < 0.92
            ? `rgba(70,96,150,${0.12 + R() * 0.18})`
            : `rgba(160,80,70,${0.1 + R() * 0.16})`;
      p.lineWidth = 0.35 + R() * 0.5;
      p.beginPath();
      p.moveTo(x, y);
      p.quadraticCurveTo(
        x + Math.cos(a) * L * 0.5 - Math.sin(a) * bend,
        y + Math.sin(a) * L * 0.5 + Math.cos(a) * bend,
        x + Math.cos(a) * L,
        y + Math.sin(a) * L,
      );
      p.stroke();
    }
    // a faint darkening toward the edges, as a sheet under a lamp
    const v = p.createRadialGradient(
      W / 2,
      H / 2,
      Math.min(W, H) * 0.3,
      W / 2,
      H / 2,
      Math.hypot(W, H) * 0.62,
    );
    v.addColorStop(0, "rgba(60,50,40,0)");
    v.addColorStop(1, "rgba(60,50,40,.13)");
    p.fillStyle = v;
    p.fillRect(0, 0, W, H);
  }

  // --- painting -------------------------------------------------------------------
  function makeGrain() {
    const g = document.createElement("canvas");
    g.width = g.height = 192;
    const x = g.getContext("2d");
    const im = x.createImageData(192, 192);
    const R = rng(42);
    for (let i = 0; i < im.data.length; i += 4) {
      const r = R();
      im.data[i + 3] = Math.round(Math.pow(r, 1.6) * 235);
    }
    x.putImageData(im, 0, 0);
    grain = ink.createPattern(g, "repeat");
    // one grain per device pixel, like paper under a pencil
    grain.setTransform(new DOMMatrix().scale(1 / d));
  }

  /** where the camera is during a trip, and how far the boson has reached (0..1) */
  function tripAt(T) {
    const τ = T - trip.start;
    const pop = trip.pop;
    if (τ < POP) {
      // out it springs, a little past its length and back
      const f = clamp(τ / POP, 0, 1);
      const back = 1 + 2.4 * Math.pow(f - 1, 3) + 1.4 * Math.pow(f - 1, 2);
      return { c: { ...trip.cam }, u: pop * back };
    }
    const tip = [mix(trip.from[0], trip.land[0], pop), mix(trip.from[1], trip.land[1], pop)];
    if (τ < POP + ZOOM_IN) {
      const f = ease((τ - POP) / ZOOM_IN);
      return {
        c: {
          x: mix(trip.cam.x, tip[0], f),
          y: mix(trip.cam.y, tip[1], f),
          z: mix(trip.cam.z, CLOSE, f),
        },
        u: pop,
      };
    }
    if (τ < POP + ZOOM_IN + RIDE) {
      const u = mix(pop, 1, ease((τ - POP - ZOOM_IN) / RIDE));
      // pulled back a little mid-flight, so the distance reads
      const z = CLOSE - 0.8 * Math.sin(Math.PI * u);
      return {
        c: { x: mix(trip.from[0], trip.land[0], u), y: mix(trip.from[1], trip.land[1], u), z },
        u,
      };
    }
    const g = ease((τ - POP - ZOOM_IN - RIDE) / LAND);
    const r = trip.rest;
    return {
      c: { x: mix(trip.land[0], r.x, g), y: mix(trip.land[1], r.y, g), z: mix(CLOSE, r.z, g) },
      u: 1,
    };
  }

  function paint() {
    const T = clock();
    let reach = 1;
    if (trip) {
      const at = tripAt(T);
      Object.assign(cam, at.c);
      reach = at.u;
      if (T - trip.start >= POP + ZOOM_IN + RIDE + LAND) finishTrip();
    } else if (slide) {
      const f = ease((T - slide.at) / 0.45);
      cam.x = mix(slide.from, slide.to, f);
      cam.y = mix(slide.fromY, slide.toY, f);
      if (f >= 1) slide = null;
    }
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.clearRect(0, 0, inkCv.width, inkCv.height);
    ink.lineCap = "round";
    ink.lineJoin = "round";
    if (here) drawStrand(here, T);
    if (there) drawStrand(there, T);
    useCamera();
    if (trail && !trip) {
      drawStroke(trail.stroke, T, 1);
      drawTree(trail.tree, 1);
      drawMath(trail.math, 1);
    }
    if (trip) {
      drawStroke(trip.glu, T, reach);
      drawTree(trip.tree, reach);
      drawMath(trip.math, reach);
    }
    // paper grain lifts graphite off at random, the texture of a pencil line
    ink.save();
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.globalCompositeOperation = "destination-out";
    ink.fillStyle = grain;
    ink.fillRect(0, 0, inkCv.width, inkCv.height);
    ink.restore();
    for (const S of [here, there]) {
      if (!S) continue;
      drawNames(S, T);
      drawLabels(S, T);
    }
    drawBubble();

    main.setTransform(1, 0, 0, 1, 0, 0);
    main.clearRect(0, 0, cv.width, cv.height);
    main.drawImage(inkCv, 0, 0);
  }

  // --- trips between strands ------------------------------------------------------
  /**
   * Leave for universe `to`: a boson pops out of the strand at the selected post and carries the
   * view over. The other strand waits where it is heading, already drawn; its posts are written
   * out from where the boson attaches, starting at the post nearest in time.
   */
  function go(to) {
    if (trip || !here || to === here.line || to < 0 || to >= LINES) return;
    const T = clock();
    bubble = null;
    const S = here;
    const it = S.cur >= 0 ? S.items[S.cur] : null;
    const from = it ? it.v : [S.origin[0] + ((S.n + 1) * S.step) / 2, S.origin[1]];
    // Straight out from the side away from this post's title. The other strand's titles are
    // set so the one it lands on hangs away from the gluon, which stays drawn there. On a
    // portrait screen the titles all hang right, so it leaves up and to the right and stays
    // on the other strand's left, its gluon side.
    const away = -(it?.side ?? -1);
    const dir = portrait ? [0.6, 0.8] : [0, away];
    const far = Math.max(W, H) * 1.25;
    const land = [from[0] + dir[0] * far, from[1] + dir[1] * far];
    const items = strand(all, to, !portrait);
    const post = it ? it.post : posts.length - 1;
    let j = items.findIndex((x) => x.post === post);
    if (j < 0) j = nearest(items, post);
    const first = j >= 0 && j % 2 === 1 ? -away : away;
    const sj = j >= 0 ? items[j].s : (items.length + 1) / 2;
    const stepB = stepFor(items.length);
    const landAt = T + (reduce ? 0 : POP + ZOOM_IN + RIDE);
    const B = makeStrand(to, null, landAt, sj, j, [land[0] - sj * stepB, land[1]], first);
    o.onUniverse(to);
    if (j >= 0)
      o.onLive(`${names[to]}: ${titleOf(posts[B.items[j].post])}, ${posts[B.items[j].post].date}`);
    else o.onLive(names[to]);
    if (reduce) {
      here = B;
      trail = null;
      settle(true);
      kick();
      return;
    }
    there = B;
    trip = {
      start: T,
      from,
      land,
      // the length it first springs out to, as a share of the whole way
      pop: Math.min(0.2, 70 / far),
      cam: { ...cam },
      rest: rest(B),
      glu: stroke(coil(from, land), 4000 + to * 7 + (it?.post ?? 0), 0, 1, { width: 1.3 }),
      tree: tree(from, land, 4100 + to * 7 + (it?.post ?? 0)),
      math: blackboard(from, land, 4200 + to * 7 + (it?.post ?? 0)),
    };
    slide = null;
    kick();
  }

  /**
   * Tree-level side branches along a travelling gluon. Off the gluon itself only gluons branch
   * (a three-gluon vertex, now and then a four-gluon one); a branch may split once or twice more,
   * but only the way the Lagrangian allows: a gluon into two gluons or a quark pair, a photon
   * into a quark pair, a quark into a quark and a gluon or a photon. No branch rejoins another
   * (no loops), and the stretches near either strand stay bare so the posts there read cleanly.
   * Each piece is drawn as the gluon's head passes its root. Its vertices can be clicked.
   */
  function tree(from, land, seed) {
    const R = rng(seed);
    const dx = land[0] - from[0];
    const dy = land[1] - from[1];
    const L = Math.hypot(dx, dy) || 1;
    const base = Math.atan2(dy, dx);
    const pieces = [];
    const vertices = [];
    // `anti`: a quark line whose arrow runs back toward its root
    const line = (kind, anti, a, b, k) =>
      kind === "gluon"
        ? [stroke(coil(a, b, 2.6, 6.5), k, 0, 1, { width: 1.05 })]
        : kind === "photon"
          ? [stroke(wave(a, b), k, 0, 1, { width: 1 })]
          : [
              stroke(segment(a, b), k, 0, 1, { width: 1.1 }),
              anti ? arrow(b, a, k + 1) : arrow(a, b, k + 1),
            ];
    const branch = (kind, anti, root, angle, len, u, span, depth, k) => {
      const end = [root[0] + Math.cos(angle) * len, root[1] + Math.sin(angle) * len];
      pieces.push({ strokes: line(kind, anti, root, end, k), u, span, dot: root });
      if (depth >= 2 || R() >= (depth === 0 ? 0.7 : 0.4)) return;
      let type;
      let kids;
      if (kind === "gluon") {
        [type, kids] =
          R() < 0.55
            ? [
                "ggg",
                [
                  ["gluon", false],
                  ["gluon", false],
                ],
              ]
            : [
                "qqg",
                [
                  ["quark", false],
                  ["quark", true],
                ],
              ];
      } else if (kind === "photon") {
        [type, kids] = [
          "qqa",
          [
            ["quark", false],
            ["quark", true],
          ],
        ];
      } else {
        const boson = R() < 0.6 ? "gluon" : "photon";
        [type, kids] = [
          boson === "gluon" ? "qqg" : "qqa",
          [
            ["quark", anti],
            [boson, false],
          ],
        ];
      }
      vertices.push({ at: end, type, u: u + span });
      const spread = 0.35 + R() * 0.3;
      kids.forEach(([kk, aa], j) => {
        const sgn = j ? 1 : -1;
        branch(
          kk,
          aa,
          end,
          angle + sgn * spread,
          len * (0.45 + R() * 0.25),
          u + span * 0.9,
          span * 0.8,
          depth + 1,
          k + 10 + sgn,
        );
      });
    };
    const count = 10 + Math.floor(R() * 5);
    for (let i = 0; i < count; i++) {
      const u = 0.12 + ((i + R() * 0.6) / count) * 0.68;
      const root = [from[0] + dx * u, from[1] + dy * u];
      const four = R() < 0.18;
      // short enough that a branch never reaches a strand
      const len = Math.min(L * 0.12, 60 + R() * 110) * (four ? 0.75 : 1);
      const sides = four ? [-1, 1] : [i % 2 ? 1 : -1];
      for (const side of sides) {
        const angle = base + side * (0.5 + R() * 0.55);
        branch("gluon", false, root, angle, len, u, 0.06, 0, seed + i * 31 + (side > 0 ? 7 : 0));
      }
      vertices.push({ at: root, type: four ? "gggg" : "ggg", u });
    }
    return { pieces, vertices };
  }

  /** a quark line's arrow, halfway along a to b */
  function arrow(a, b, seed) {
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const p = (r, t) => [m[0] + Math.cos(ang + t) * r, m[1] + Math.sin(ang + t) * r];
    return stroke([p(5.5, 2.5), p(3, 0), p(5.5, -2.5)], seed, 0, 1, { width: 1 });
  }

  // --- the working behind it ----------------------------------------------------------
  // While the branches grow, the sums they stand for are written faintly beside them: the path
  // integral for the amplitude and the SU(2) algebra its gluons carry. `^{}` raises, `_{}`
  // lowers (right after a raise it stacks under it), `\m{a b; c d}` is a 2x2 matrix.
  const EQUATIONS = [
    "⟨f|i⟩ = ∫𝒟ψ̄ 𝒟ψ 𝒟A e^{ i∫d⁴x ℒ[ψ̄, ψ, A]}",
    "ℒ = ψ̄(iγ^{μ}D_{μ} − m)ψ − ¼ F^{a}_{μν}F^{aμν}",
    "D_{μ} = ∂_{μ} − ig A^{a}_{μ} T^{a}",
    "T^{a} = ½ σ^{a},   [T^{a}, T^{b}] = iε^{abc}T^{c}",
    "σ^{1} = \\m{0 1; 1 0}   σ^{2} = \\m{0 −i; i 0}   σ^{3} = \\m{1 0; 0 −1}",
    "F^{a}_{μν} = ∂_{μ}A^{a}_{ν} − ∂_{ν}A^{a}_{μ} + g ε^{abc}A^{b}_{μ}A^{c}_{ν}",
    "Tr(T^{a}T^{b}) = ½ δ^{ab},   T^{a}T^{a} = ¾ 𝟙",
    "Z[J] = ∫𝒟A e^{ iS[A] + i∫J·A}",
  ];
  const MATH = (px) =>
    `italic 400 ${px}px "Times New Roman", "STIX Two Math", "Cambria Math", serif`;

  /** split an equation into runs: [text, kind] with kind "", "^", "_" or "m" (matrix rows) */
  function runs(eq) {
    const out = [];
    let buf = "";
    for (let i = 0; i < eq.length; ) {
      const two = eq.slice(i, i + 2);
      if (two === "^{" || two === "_{" || eq.startsWith("\\m{", i)) {
        if (buf) out.push([buf, ""]);
        buf = "";
        const open = eq.indexOf("{", i);
        const close = eq.indexOf("}", open);
        const body = eq.slice(open + 1, close);
        out.push(
          two[0] === "\\"
            ? [body.split(";").map((r) => r.trim().split(/\s+/)), "m"]
            : [body, two[0]],
        );
        i = close + 1;
      } else {
        buf += eq[i++];
      }
    }
    if (buf) out.push([buf, ""]);
    return out;
  }

  /** lay an equation out at size px from (0, 0): pieces to draw, and its width */
  function typeset(eq, px) {
    const items = [];
    let x = 0;
    let raisedAt = null; // where the last superscript started, for a subscript to stack under
    let raisedEnd = 0;
    for (let [t, kind] of runs(eq)) {
      if (kind === "m") {
        const f = px * 0.78;
        ink.font = MATH(f);
        const cols = [0, 1].map((c) =>
          Math.max(...t.map((r) => ink.measureText(r[c] ?? "").width)),
        );
        const w = cols[0] + cols[1] + f * 0.9;
        items.push({ kind, rows: t, x: x + px * 0.35, f, cols, w });
        x += w + px * 0.7;
        raisedAt = null;
        continue;
      }
      const f = kind ? px * 0.66 : px;
      ink.font = MATH(f);
      // a combining macron (ψ̄) sits wherever the font puts it, so it is drawn as a line instead
      const bars = [];
      const plain = t.replace(/(.)\u0304/gu, (m, ch, i) => {
        const before = t.slice(0, i).replace(/\u0304/g, "");
        bars.push([ink.measureText(before).width, ink.measureText(ch).width]);
        return ch;
      });
      t = plain;
      const w = ink.measureText(t).width;
      let at = x;
      if (kind === "_" && raisedAt !== null) at = raisedAt;
      const y = kind === "^" ? -px * 0.42 : kind === "_" ? px * 0.24 : 0;
      items.push({ kind, t, x: at, y, f, bars });
      if (kind === "^") {
        raisedAt = x;
        raisedEnd = x + w;
        x += w;
      } else if (kind === "_" && at !== x) {
        x = Math.max(raisedEnd, at + w);
        raisedAt = null;
      } else {
        x = at + w;
        raisedAt = null;
      }
    }
    return { items, w: x };
  }

  /** equations set beside the gluon's path, alternating sides, each written as the head passes */
  function blackboard(from, land, seed) {
    const R = rng(seed);
    const dx = land[0] - from[0];
    const dy = land[1] - from[1];
    const L = Math.hypot(dx, dy) || 1;
    const n = EQUATIONS.length;
    const order = EQUATIONS.map((_, i) => i).sort(() => R() - 0.5);
    return order.map((e, i) => {
      const u = 0.08 + (i / n) * 0.72 + R() * 0.03;
      const px = 17 + R() * 4;
      const { items, w } = typeset(EQUATIONS[e % n], px);
      const side = i % 2 ? 1 : -1;
      // off the path by more than half its width, so it sits beside the branches, not on them
      const off = side * (w * 0.5 + 70 + R() * 60);
      const at = [from[0] + dx * u - (dy / L) * off, from[1] + dy * u + (dx / L) * off];
      return { items, w, at, u, tilt: (R() - 0.5) * 0.06 };
    });
  }

  function drawMath(list, reach) {
    const z = cam.z;
    for (const m of list) {
      const f = clamp((reach - m.u + 0.1) / 0.16, 0, 1);
      if (f <= 0) continue;
      const [sx, sy] = toScreen(...m.at);
      ink.save();
      ink.setTransform(z * d, 0, 0, z * d, sx * d, sy * d);
      ink.rotate(m.tilt);
      ink.translate(-m.w / 2, 0);
      ink.beginPath();
      ink.rect(-4, -40, (m.w + 8) * f, 80);
      ink.clip();
      ink.fillStyle = "rgba(52,48,56,.5)";
      ink.strokeStyle = "rgba(52,48,56,.5)";
      drawEq(m.items);
      ink.restore();
    }
  }

  /** a set equation (from typeset) at the origin of the current transform */
  function drawEq(items) {
    ink.lineWidth = 0.8;
    ink.textBaseline = "alphabetic";
    for (const it of items) {
      if (it.kind !== "m") {
        ink.font = MATH(it.f);
        ink.fillText(it.t, it.x, it.y);
        for (const [bx, bw] of it.bars ?? [])
          ink.fillRect(it.x + bx + bw * 0.22, it.y - it.f * 0.66, bw * 0.7, it.f * 0.055);
        continue;
      }
      // a 2x2 matrix between hand-drawn round brackets
      ink.font = MATH(it.f);
      const h = it.f * 2.3;
      const top = -it.f * 1.45;
      it.rows.forEach((r, k) => {
        const y = top + it.f * (1.05 + k * 1.1);
        ink.fillText(
          r[0] ?? "",
          it.x + it.f * 0.3 + it.cols[0] - ink.measureText(r[0] ?? "").width,
          y,
        );
        ink.fillText(
          r[1] ?? "",
          it.x + it.f * 0.6 + it.cols[0] + it.cols[1] - ink.measureText(r[1] ?? "").width,
          y,
        );
      });
      for (const [x0, dir] of [
        [it.x, 1],
        [it.x + it.w, -1],
      ]) {
        ink.beginPath();
        ink.moveTo(x0 + dir * it.f * 0.25, top + it.f * 0.1);
        ink.quadraticCurveTo(
          x0 - dir * it.f * 0.1,
          top + h / 2,
          x0 + dir * it.f * 0.25,
          top + h - it.f * 0.1,
        );
        ink.stroke();
      }
    }
  }

  // --- what a vertex stands for --------------------------------------------------------
  // the interaction term of each kind of vertex, with D_μ = ∂_μ − igA^a_μT^a as written behind
  const TERMS = {
    qqg: {
      name: ["쿼크–글루온", "Quark–gluon"],
      term: "g ψ̄γ^{μ}T^{a}ψ A^{a}_{μ}",
      say: [
        "쿼크가 글루온을 내거나 흡수한다. 색이 Tᵃ만큼 돈다.",
        "A quark emits or absorbs a gluon; its colour turns by Tᵃ.",
      ],
    },
    qqa: {
      name: ["쿼크–광자", "Quark–photon"],
      term: "eQ ψ̄γ^{μ}ψ A_{μ}",
      say: [
        "전하를 띤 쿼크가 광자를 낸다. 색은 그대로다.",
        "A charged quark emits a photon. Its colour stays.",
      ],
    },
    ggg: {
      name: ["세 글루온", "Three gluons"],
      term: "−g ε^{abc}(∂_{μ}A^{a}_{ν})A^{bμ}A^{cν}",
      say: [
        "글루온이 글루온과 직접 붙는다. 게이지군이 비가환이라 −¼F²에서 나오는 항.",
        "Gluons couple to gluons directly: the non-abelian part of −¼F².",
      ],
    },
    gggg: {
      name: ["네 글루온", "Four gluons"],
      term: "−¼g² ε^{eab}ε^{ecd}A^{a}_{μ}A^{b}_{ν}A^{cμ}A^{dν}",
      say: [
        "−¼F²의 g² 차수 항. 네 글루온이 한 점에서 만난다.",
        "The g² piece of −¼F²: four gluons meet at one point.",
      ],
    },
  };
  const NAME = `600 11.5px ${FONT}`;
  const SAY = `400 12.5px ${FONT}`;
  let bubble = null; // the vertex whose term is shown, and when it was opened

  /** a rounded box with a tail pointing at the clicked vertex, its term written inside */
  function drawBubble() {
    if (!bubble) return;
    const info = TERMS[bubble.v.type];
    const k = lang === "en" ? 1 : 0;
    const [vx, vy] = toScreen(...bubble.v.at);
    if (vx < -10 || vx > W + 10 || vy < -10 || vy > H + 10) return;
    ink.save();
    ink.setTransform(d, 0, 0, d, 0, 0);
    ink.globalAlpha = clamp((clock() - bubble.at) / 0.18, 0, 1);
    ink.strokeStyle = `rgba(${RED},.9)`;
    ink.lineWidth = 1.3;
    ink.beginPath();
    ink.arc(vx, vy, 6, 0, 6.283);
    ink.stroke();

    const eq = typeset(info.term, 18);
    ink.font = SAY;
    const rows = wrap(info.say[k], 250);
    const sayW = Math.max(...rows.map((r) => ink.measureText(r).width));
    ink.font = NAME;
    const nameW = ink.measureText(info.name[k]).width;
    const pad = 13;
    const w = Math.ceil(Math.max(eq.w, sayW, nameW)) + pad * 2;
    const h = pad + 13 + 10 + 24 + 8 + rows.length * 18 + pad - 4;
    const gap = 13;
    const top = portrait ? 170 : 70;
    const above = vy - gap - h > top || vy + gap + h > H - 80;
    const bx = clamp(vx - w / 2, 8, W - w - 8);
    const by = above ? vy - gap - h : vy + gap;
    const edge = above ? by + h : by;
    const tx = clamp(vx, bx + 18, bx + w - 18);
    const tip = above ? vy - 8 : vy + 8;

    ink.fillStyle = "rgba(247,244,236,.97)";
    ink.strokeStyle = `rgba(${GRAPHITE},.55)`;
    ink.lineWidth = 1;
    ink.beginPath();
    ink.roundRect(bx, by, w, h, 10);
    ink.fill();
    ink.stroke();
    // the tail, filled over the box's edge so the two read as one shape
    ink.beginPath();
    ink.moveTo(tx - 7, edge);
    ink.lineTo(tip === vy ? vx : clamp(vx, tx - 14, tx + 14), tip);
    ink.lineTo(tx + 7, edge);
    ink.closePath();
    ink.fill();
    ink.beginPath();
    ink.moveTo(tx - 7, edge);
    ink.lineTo(clamp(vx, tx - 14, tx + 14), tip);
    ink.lineTo(tx + 7, edge);
    ink.stroke();

    ink.textBaseline = "top";
    ink.font = NAME;
    ink.fillStyle = `rgba(${RED},.9)`;
    ink.fillText(info.name[k], bx + pad, by + pad);
    ink.save();
    ink.translate(bx + pad, by + pad + 13 + 10 + 17);
    ink.fillStyle = "rgba(26,24,30,.92)";
    ink.strokeStyle = "rgba(26,24,30,.92)";
    drawEq(eq.items);
    ink.restore();
    ink.textBaseline = "top";
    ink.font = SAY;
    ink.fillStyle = "rgba(48,46,52,.82)";
    rows.forEach((r, i) => ink.fillText(r, bx + pad, by + pad + 13 + 10 + 24 + 8 + i * 18));
    ink.restore();
  }

  function drawTree(t, reach) {
    for (const b of t.pieces) {
      const f = clamp((reach - b.u) / b.span, 0, 1);
      if (f <= 0) continue;
      for (const s of b.strokes) drawStroke(s, 0, f);
      ink.fillStyle = `rgba(${GRAPHITE},.8)`;
      ink.beginPath();
      ink.arc(b.dot[0], b.dot[1], 2.1, 0, 6.283);
      ink.fill();
    }
  }

  function finishTrip() {
    here = there;
    there = null;
    const pts = [trip.from, trip.land, ...trip.tree.vertices.map((v) => v.at)];
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    trail = {
      stroke: trip.glu,
      tree: trip.tree,
      math: trip.math,
      box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    };
    trip = null;
    Object.assign(cam, rest(here));
  }

  function stepFor(n) {
    return portrait
      ? Math.min(130, Math.max(70, span / Math.max(2, n + 1)))
      : Math.min(230, Math.max(110, span / Math.max(2, n + 1)));
  }

  // --- loop: only while something is being written or moving -----------------------
  let raf = 0;
  let alive = true;
  function kick() {
    if (!raf && alive) raf = requestAnimationFrame(frame);
  }
  function busy(T) {
    if (trip || slide) return true;
    if (T < selBorn + 0.35) return true;
    if (bubble && T < bubble.at + 0.2) return true;
    if (!here) return false;
    const last = Math.max(here.postsAt ?? 0, here.lineAt ?? -1e6) + 2.6;
    return T < last;
  }
  function frame() {
    raf = 0;
    paint();
    if (busy(clock())) kick();
  }

  // --- input ----------------------------------------------------------------------
  function select(i) {
    const S = here;
    if (!S || trip || i < 0 || i >= S.n || i === S.cur) return;
    S.cur = i;
    selBorn = clock();
    const it = S.items[i];
    const [x, y] = toScreen(...it.v);
    const at = portrait ? y : x;
    const size = portrait ? H : W;
    // back onto the strand if it was dragged off along a gluon, and along it if needed
    const along = at < size * 0.18 || at > size * 0.82;
    if (along || cam.y !== S.origin[1]) {
      const [lo, hi] = panRange(S);
      const to = along ? clamp(it.v[0], lo, hi) : cam.x;
      if (reduce) Object.assign(cam, { x: to, y: S.origin[1] });
      else slide = { from: cam.x, to, fromY: cam.y, toY: S.origin[1], at: clock() };
    }
    o.onLive(`${titleOf(posts[it.post])}, ${posts[it.post].date}`);
    kick();
  }

  function hit(px, py) {
    const S = here;
    if (!S || trip) return null;
    let best = null;
    let bd = 22;
    const near = (pt, r, what) => {
      const [x, y] = toScreen(...pt);
      const dd = Math.hypot(x - px, y - py);
      if (dd < Math.min(bd, r)) {
        bd = dd;
        best = what;
      }
    };
    S.items.forEach((it, i) => {
      near(it.end, 22, { item: i });
      near(it.v, 16, { item: i });
    });
    if (trail) for (const v of trail.tree.vertices) near(v.at, 14, { vertex: v });
    if (best) return best;
    // a written title is as good as its vertex
    for (const b of S.labels) {
      const [sx, sy] = toScreen(...S.items[b.i].end);
      if (
        px >= sx + b.dx - 4 &&
        px <= sx + b.dx + b.w + 4 &&
        py >= sy + b.dy - 4 &&
        py <= sy + b.dy + b.h + 4
      )
        return { item: b.i };
    }
    return null;
  }

  let down = null;
  const local = (e) => {
    const r = stage.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  function onDown(e) {
    const [x, y] = local(e);
    down = { x, y, cx: cam.x, cy: cam.y, moved: false };
    stage.setPointerCapture?.(e.pointerId);
  }
  function onMove(e) {
    const [x, y] = local(e);
    if (!down) {
      const h = hit(x, y);
      const b = here ? bounds(here) : { x: [0, 0], y: [0, 0] };
      const free = b.x[1] > b.x[0] || b.y[1] > b.y[0];
      stage.style.cursor = h ? "pointer" : free ? "grab" : "default";
      return;
    }
    const dx = x - down.x;
    const dy = y - down.y;
    if (!down.moved && Math.hypot(dx, dy) < 6) return;
    down.moved = true;
    if (trip || !here) return;
    slide = null;
    const b = bounds(here);
    // the point under the pointer follows it
    const wx = portrait ? dy : -dx;
    const wy = portrait ? dx : -dy;
    cam.x = clamp(down.cx + wx / cam.z, ...b.x);
    cam.y = clamp(down.cy + (portrait ? -wy : wy) / cam.z, ...b.y);
    kick();
  }
  function onUp(e) {
    if (!down) return;
    const was = down;
    down = null;
    if (was.moved || e.type === "pointercancel") return;
    const h = hit(...local(e));
    if (h?.vertex) {
      bubble = bubble?.v === h.vertex ? null : { v: h.vertex, at: clock() };
      if (bubble) {
        const k = lang === "en" ? 1 : 0;
        const info = TERMS[h.vertex.type];
        o.onLive(`${info.name[k]}: ${info.say[k]}`);
      }
      kick();
      return;
    }
    if (bubble) {
      bubble = null;
      kick();
    }
    if (!h) return;
    if (h.item === here.cur) o.onOpen(posts[here.items[h.item].post].slug);
    else select(h.item);
  }
  function onWheel(e) {
    if (!here || trip) return;
    const [lo, hi] = panRange(here);
    if (hi <= lo) return;
    e.preventDefault();
    const delta = portrait
      ? -e.deltaY
      : Math.abs(e.deltaX) > Math.abs(e.deltaY)
        ? e.deltaX
        : e.deltaY;
    slide = null;
    cam.x = clamp(cam.x + delta, lo, hi);
    kick();
  }
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || !here) return;
    const t = e.target;
    if (
      t?.tagName === "INPUT" ||
      t?.tagName === "TEXTAREA" ||
      t?.tagName === "BUTTON" ||
      t?.tagName === "A" ||
      t?.closest?.("dialog")
    )
      return;
    if (e.key === "Escape" && bubble) {
      bubble = null;
      kick();
      e.preventDefault();
      return;
    }
    const next = portrait ? "ArrowUp" : "ArrowRight";
    const prev = portrait ? "ArrowDown" : "ArrowLeft";
    if (e.key === next) select(Math.min(here.n - 1, here.cur + 1));
    else if (e.key === prev) select(Math.max(0, here.cur - 1));
    else if (e.key === "Enter" && here.cur >= 0) o.onOpen(posts[here.items[here.cur].post].slug);
    else if (/^[1-4]$/.test(e.key)) go(Number(e.key) - 1);
    else return;
    e.preventDefault();
  }

  // --- start ----------------------------------------------------------------------
  const startPost = (() => {
    const i = o.select ? posts.findIndex((p) => p.slug === o.select) : -1;
    return i >= 0 ? i : posts.length - 1;
  })();
  const startLine = startPost >= 0 ? (posts[startPost].lines[0] ?? 0) : 0;

  const ro = new ResizeObserver(() => {
    resize();
    kick();
  });
  resize();
  {
    const items = strand(all, startLine, !portrait);
    const cur = items.findIndex((x) => x.post === startPost);
    const start = reduce ? -1e6 : 0;
    here = makeStrand(startLine, start, start + 0.12, -0.3, cur);
    settle(true);
  }
  ro.observe(stage);
  stage.addEventListener("pointerdown", onDown);
  stage.addEventListener("pointermove", onMove);
  stage.addEventListener("pointerup", onUp);
  stage.addEventListener("pointercancel", onUp);
  stage.addEventListener("wheel", onWheel, { passive: false });
  addEventListener("keydown", onKey);
  o.onUniverse(startLine);
  if (here.cur >= 0) {
    const p = posts[here.items[here.cur].post];
    o.onLive(`${names[startLine]}: ${titleOf(p)}, ${p.date}`);
  }
  kick();

  return {
    /** go to another universe, from the selected post */
    goTo(line) {
      go(line);
    },
    setLang(l) {
      lang = l;
      names = o.names(l);
      for (const S of [here, there]) if (S) placeLabels(S);
      kick();
    },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      inkCv.width = inkCv.height = 0;
      o.paper.width = o.paper.height = 0;
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerup", onUp);
      stage.removeEventListener("pointercancel", onUp);
      stage.removeEventListener("wheel", onWheel);
      removeEventListener("keydown", onKey);
    },
  };
}
