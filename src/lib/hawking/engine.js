/* eslint-disable-next-line @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- canvas drawing code, kept untyped like the Penrose engine.
//
// The Hawking view of the home page. One universe is shown at a time: a black hole (hole.js, a
// WebGL shader) with that universe's posts on a curve winding out of it (layout.ts), drawn on a
// 2D canvas over it. Picking another universe falls through the horizon: the view dives into the
// hole until the shadow covers everything, and the next universe opens ahead through a widening
// ring, its own hole coming up from the distance while its posts stream out to their places.
//
// The 2D layer is repainted only when something on it moves. The hole's gas keeps turning, so
// the shader runs on at about thirty frames a second at rest, and its resolution drops if frames run late.

import { B_CRIT, REST, createHole } from "./hole";
import { geometry, placeLabels, spot } from "./layout";

const FONT = '"Pretendard", system-ui, sans-serif';
const INK = "243,236,226";
const BODY = "214,207,197";
const FAINT = "200,195,215";

// Each universe has its own hole: the gas's colours (cool, mid, hot), the sky's seed, how the
// camera sits (height above the disk, roll), the disk's size and how fast the hole spins (as a
// fraction of the most it can: the faster, the further in the disk reaches and the more the
// shadow is flattened on the side turning towards the camera). `ui` marks the selected post.
// In the order of UNIVERSES: physics, math, dev, thoughts.
export const LOOKS = [
  {
    lo: [0.85, 0.2, 0.04],
    mid: [1.0, 0.58, 0.22],
    hi: [1.0, 0.94, 0.82],
    seed: 3.1,
    elev: 0.16,
    roll: -0.24,
    outer: 9.5,
    spin: 0.9,
    ui: "255,168,96",
  },
  {
    lo: [0.12, 0.26, 0.9],
    mid: [0.42, 0.68, 1.0],
    hi: [0.9, 0.97, 1.0],
    seed: 17.7,
    elev: 0.36,
    roll: 0.2,
    outer: 8.5,
    spin: 0.6,
    ui: "140,186,255",
  },
  {
    lo: [0.02, 0.45, 0.36],
    mid: [0.3, 0.88, 0.68],
    hi: [0.9, 1.0, 0.93],
    seed: 41.3,
    elev: 0.08,
    roll: 0.06,
    outer: 10.5,
    spin: 0.98,
    ui: "112,226,180",
  },
  {
    lo: [0.46, 0.1, 0.66],
    mid: [0.88, 0.44, 0.9],
    hi: [1.0, 0.9, 1.0],
    seed: 67.9,
    elev: 0.6,
    roll: -0.5,
    outer: 8.0,
    spin: 0.8,
    ui: "226,150,236",
  },
];

// falling through, in seconds: the dive, the dark inside, and coming out the other side
const DIVE = 1.7;
const DARK = 0.3;
const RISE = 1.7;
// the dive ends close over the horizon, where the shadow has swallowed the whole view
const DEEP = 1.8;
// how far off the next universe's hole is first seen, in resting distances
const FAR = 3.2;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (f) => (f <= 0 ? 0 : f >= 1 ? 1 : f * f * (3 - 2 * f));
const easeOut = (f) => 1 - (1 - clamp(f, 0, 1)) ** 3;
const easeInOut = (f) => (f < 0.5 ? 4 * f * f * f : 1 - (-2 * f + 2) ** 3 / 2);
const mix = (a, b, f) => a + (b - a) * f;
const shadowAt = (dist) => Math.tan(Math.asin(Math.min(0.999, B_CRIT / dist)));

/**
 * @param {object} o
 * @param {HTMLCanvasElement} o.canvas the 2D layer: posts, their curve and their labels
 * @param {HTMLCanvasElement} o.gl the WebGL layer under it: the hole and the sky
 * @param {HTMLElement} o.stage the full-size element around both: it takes the input and sets the size
 * @param {{ slug: string, title: string, titleEn?: string, date: string, lines: number[] }[]} o.posts newest first; lines are 0..3
 * @param {(lang: "ko" | "en") => string[]} o.names the universes' names
 * @param {"ko" | "en"} o.lang
 * @param {string | null} o.select slug to start on (the newest post when null)
 * @param {number} [o.scale] pin the shader's render px per CSS px (otherwise it adapts)
 * @param {boolean} [o.perf] print frame timings in the corner
 * @param {(slug: string) => void} o.onOpen
 * @param {(line: number) => void} o.onUniverse the universe shown changed
 * @param {(text: string) => void} o.onLive
 */
export function createHawking(o) {
  const cv = o.canvas;
  const stage = o.stage;
  const ctx = cv.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hole = createHole(o.gl);
  const posts = o.posts;
  let lang = o.lang;
  let names = o.names(lang);
  const titleOf = (p) => (lang === "en" && p.titleEn) || p.title;

  let W = 0;
  let H = 0;
  let d = 1;
  let diag = 0;
  let G = geometry(1, 1);
  let bounds = { x: 0, y: 0, w: 0, h: 0 };
  let keepOut = [];
  let holeDiscs = [];

  // --- what is shown ---------------------------------------------------------------
  let uni = 0;
  /** this universe's posts (indices into posts), newest first */
  let items = [];
  /** per item: where its label hangs off its dot (ox, oy, ax, ay), alpha, and how selected it is */
  let labels = [];
  let cur = -1;
  /** the place along the curve that sits at the focus: cur at rest, anything while moving */
  let pos = 0;
  let glide = null; // { from, to, t0, dur }
  // G.gap now, and where it is heading
  let gap = 0;
  let gapTo = 0;
  let trip = null; // { to, t0, pos0, swapped }
  let intro = null; // { t0 }
  let drag = null;
  let hover = -1;
  let snapTimer = 0;
  // the camera (warp: how far the sky is pulled into arcs, 1 while falling through) and the
  // 2D layer's share in it: scale about the hole (k), alpha, and labels' alpha
  const V = { dist: REST, zoom: 1, win: Infinity, gain: 1, warp: 0, k: 1, oa: 1, gate: 1 };

  // --- text ------------------------------------------------------------------------
  const sprites = new Map();
  const sizes = new Map();
  function dropSprites() {
    for (const s of sprites.values()) s.width = s.height = 0;
    sprites.clear();
    sizes.clear();
  }
  const type = (sel) =>
    sel
      ? {
          title: `650 ${G.portrait ? 18 : 20}px ${FONT}`,
          lh: G.portrait ? 23 : 26,
          date: `500 12.5px ${FONT}`,
          max: G.portrait ? W * 0.7 : 400,
        }
      : {
          title: `600 14.5px ${FONT}`,
          lh: 19,
          date: `500 11.5px ${FONT}`,
          max: G.portrait ? Math.min(230, W * 0.56) : 260,
        };

  function wrap(text, max) {
    const rows = [];
    let row = "";
    for (const word of text.split(/\s+/)) {
      const next = row ? `${row} ${word}` : word;
      if (row && ctx.measureText(next).width > max) {
        rows.push(row);
        row = word;
      } else row = next;
    }
    rows.push(row);
    return rows;
  }

  /** a label's rows and size: the title, wrapped, over the date */
  function measure(i, sel) {
    const key = `${i}|${sel ? 1 : 0}`;
    let m = sizes.get(key);
    if (m) return m;
    const p = posts[items[i]];
    const ty = type(sel);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.font = ty.title;
    const rows = wrap(titleOf(p), ty.max);
    let w = Math.max(...rows.map((r) => ctx.measureText(r).width));
    ctx.font = ty.date;
    w = Math.max(w, ctx.measureText(p.date).width);
    m = { rows, w: Math.ceil(w), h: rows.length * ty.lh + 16 };
    sizes.set(key, m);
    return m;
  }

  /** the label's picture, drawn once per alignment */
  function sprite(i, sel, align) {
    const key = `${i}|${sel ? 1 : 0}|${align}`;
    let s = sprites.get(key);
    if (s) return s;
    const p = posts[items[i]];
    const m = measure(i, sel);
    const ty = type(sel);
    s = document.createElement("canvas");
    s.width = Math.ceil((m.w + 4) * d);
    s.height = Math.ceil((m.h + 4) * d);
    const g = s.getContext("2d");
    g.setTransform(d, 0, 0, d, 0, 0);
    g.textBaseline = "top";
    g.textAlign = align < 0.25 ? "left" : align > 0.75 ? "right" : "center";
    const x = 2 + m.w * (align < 0.25 ? 0 : align > 0.75 ? 1 : 0.5);
    g.font = ty.title;
    g.fillStyle = sel ? `rgb(${INK})` : `rgba(${BODY},.86)`;
    m.rows.forEach((r, k) =>
      g.fillText(r, x, 2 + k * ty.lh + (ty.lh - parseFloat(ty.title.split(" ")[1])) / 2),
    );
    g.font = ty.date;
    g.fillStyle = sel ? `rgb(${LOOKS[uni].ui})` : `rgba(${FAINT},.55)`;
    g.fillText(p.date, x, 2 + m.rows.length * ty.lh + 2);
    sprites.set(key, s);
    return s;
  }

  // --- layout ----------------------------------------------------------------------
  function resize() {
    const r = stage.getBoundingClientRect();
    W = Math.max(1, r.width);
    H = Math.max(1, r.height);
    d = Math.min(2, devicePixelRatio || 1);
    diag = Math.hypot(W, H);
    cv.width = Math.round(W * d);
    cv.height = Math.round(H * d);
    cv.style.width = `${W}px`;
    cv.style.height = `${H}px`;
    G = geometry(W, H);
    bounds = { x: 14, y: 14, w: W - 28, h: H - 28 };
    // the page's own corners and the universes below
    keepOut = [
      { x: 0, y: 0, w: 156, h: W >= 640 ? 222 : 112 },
      { x: W - 100, y: 0, w: 100, h: 56 },
      { x: W / 2 - 160, y: H - 78, w: 320, h: 78 },
    ];
    sizeHole();
    dropSprites();
    setDiscs();
    relayout(true);
  }

  // the hole, its lensed halo and its disk, as discs no label may touch
  function setDiscs() {
    const L = LOOKS[uni];
    const a = (L.outer * G.shadow) / B_CRIT;
    const ux = Math.cos(L.roll);
    const uy = Math.sin(L.roll);
    const thick = a * Math.sin(L.elev);
    holeDiscs = [{ x: G.cx, y: G.cy, r: G.shadow * 2.05 }];
    for (const t of [-0.6, -0.33, 0.33, 0.6]) {
      holeDiscs.push({
        x: G.cx + ux * a * t,
        y: G.cy + uy * a * t,
        r: G.shadow * 0.45 + thick * (1 - Math.abs(t)),
      });
    }
  }

  /** where each label should hang, for the selected post at the focus */
  function relayout(snap = false) {
    for (const L of labels) L.t.a = 0;
    // on a tall screen the selected title hangs under its dot: the older posts make room for it
    gapTo = 0;
    if (cur >= 0 && G.portrait) {
      const step = G.reach * (Math.exp(G.kOut) - 1);
      gapTo = Math.max(0, measure(cur, true).h + 30 - step);
    }
    if (snap) gap = gapTo;
    G.gap = gapTo;
    if (cur >= 0) {
      const order = [cur];
      for (let k = 1; cur + k < items.length && k < 12; k++) order.push(cur + k);
      if (cur > 0) order.push(cur - 1);
      const cand = [];
      const discs = [...holeDiscs];
      for (let i = Math.max(0, cur - 5); i < cur - 1; i++) {
        const s = spot(i - cur, G);
        discs.push({ x: s.x, y: s.y, r: 9 });
      }
      for (const i of order) {
        const s = spot(i - cur, G);
        if (s.x < 10 || s.x > W - 10 || s.y < 10 || s.y > H - 10) continue;
        const m = measure(i, i === cur);
        cand.push({ i, x: s.x, y: s.y, w: m.w, h: m.h });
      }
      placeLabels(cand, bounds, keepOut, discs, { x: G.cx, y: G.cy }).forEach((p, n) => {
        if (!p) return;
        labels[cand[n].i].t = { ox: p.ox, oy: p.oy, ax: p.ax, ay: p.ay, a: 1 };
      });
    }
    G.gap = gap;
    labels.forEach((L, i) => {
      L.t.s = i === cur ? 1 : 0;
      if (snap || (L.a < 0.02 && L.t.a > 0)) {
        const a = snap ? L.t.a : L.a;
        Object.assign(L, L.t, { a, t: L.t });
      }
    });
  }

  function enter(line, want) {
    uni = line;
    items = [];
    posts.forEach((p, i) => p.lines.includes(line) && items.push(i));
    // the post asked for, or the one nearest to it in time
    cur = -1;
    let best = Infinity;
    items.forEach((p, i) => {
      const gap = Math.abs(p - want);
      if (gap < best) {
        best = gap;
        cur = i;
      }
    });
    labels = items.map(() => ({ ox: 13, oy: 0, ax: 0, ay: 0.5, a: 0, s: 0, t: {} }));
    labels.forEach((L) => (L.t = { ox: 13, oy: 0, ax: 0, ay: 0.5, a: 0, s: 0 }));
    pos = Math.max(0, cur);
    hover = -1;
    dropSprites();
    setDiscs();
    relayout(true);
  }

  const announce = () => {
    const p = cur >= 0 ? posts[items[cur]] : null;
    o.onLive(p ? `${names[uni]}: ${titleOf(p)}, ${p.date}` : names[uni]);
  };

  // --- moving ----------------------------------------------------------------------
  const clock = () => performance.now() / 1000;

  function select(i) {
    if (trip || !items.length) return;
    if (intro) {
      intro = null;
      rest();
    }
    i = clamp(i, 0, items.length - 1);
    const moved = i !== cur;
    cur = i;
    relayout();
    const gap = Math.abs(cur - pos);
    glide =
      gap < 0.001
        ? null
        : {
            from: pos,
            to: cur,
            t0: clock(),
            dur: reduce ? 0.001 : clamp(0.45 + gap * 0.12, 0.5, 1.1),
          };
    if (moved) announce();
    kick();
  }

  function go(to) {
    if (trip || to === uni || !(to >= 0 && to < LOOKS.length)) return;
    glide = null;
    intro = null;
    drag = null;
    hover = -1;
    trip = { to, t0: clock(), pos0: pos, swapped: false };
    o.onUniverse(to);
    kick();
  }

  function swap() {
    const want = cur >= 0 ? items[cur] : 0;
    enter(trip.to, want);
    trip.swapped = true;
    announce();
  }

  function rest() {
    V.dist = REST;
    V.zoom = 1;
    V.win = Infinity;
    V.gain = 1;
    V.warp = 0;
    V.k = 1;
    V.oa = 1;
    V.gate = 1;
  }

  /** advance whatever is moving; false once everything is at rest */
  function step(now, dt) {
    let moving = false;
    if (trip) {
      moving = true;
      const t = now - trip.t0;
      if (reduce) {
        // no flight: this universe dims out and the next one comes up
        if (t < 0.25) V.gain = V.oa = 1 - t / 0.25;
        else {
          if (!trip.swapped) swap();
          V.gain = V.oa = clamp((t - 0.25) / 0.35, 0, 1);
          if (t >= 0.6) trip = null;
        }
      } else if (t < DIVE) {
        const u = t / DIVE;
        // no zooming in: the hole grows only because it is near, so the sky around it stays
        // in view and is seen wrapping round the shadow for most of the fall
        V.dist = REST * (DEEP / REST) ** (u ** 1.6);
        V.zoom = 1;
        V.win = Infinity;
        V.gain = 1 - smooth((u - 0.86) / 0.14);
        V.warp = smooth(u / 0.5);
        // the posts go in first
        const v = Math.min(1, u / 0.6);
        pos = mix(trip.pos0, items.length + 2, v * v);
        V.k = 1 + 2.2 * v * v * v;
        V.oa = 1 - smooth(v / 0.65);
        V.gate = 1 - smooth(v / 0.3);
      } else if (t < DIVE + DARK) {
        if (!trip.swapped) swap();
        V.gain = 0;
        V.oa = 0;
      } else if (t < DIVE + DARK + RISE) {
        if (!trip.swapped) swap();
        const u = (t - DIVE - DARK) / RISE;
        const e = easeOut(u);
        V.dist = REST * FAR ** (1 - e);
        V.zoom = 0.5 + 0.5 * e;
        const wu = u / 0.86;
        V.win = wu >= 1 ? Infinity : diag * (0.01 + 3 * wu ** 2.6);
        V.gain = 1;
        V.warp = 1 - smooth((u - 0.12) / 0.6);
        V.k = (V.zoom * shadowAt(V.dist)) / shadowAt(REST);
        pos = mix(items.length + 1.5, Math.max(0, cur), easeOut((u - 0.22) / 0.78));
        V.oa = smooth((u - 0.2) / 0.35);
        V.gate = smooth((u - 0.72) / 0.28);
      } else {
        trip = null;
        pos = Math.max(0, cur);
        rest();
      }
    } else if (intro) {
      moving = true;
      const t = now - intro.t0;
      V.gain = smooth(t / 0.7);
      V.oa = smooth((t - 0.1) / 0.5);
      V.gate = smooth((t - 0.85) / 0.4);
      pos = mix(items.length + 1.5, Math.max(0, cur), easeOut((t - 0.1) / 1.15));
      if (t >= 1.3) {
        intro = null;
        pos = Math.max(0, cur);
        rest();
      }
    } else if (glide) {
      moving = true;
      const f = (now - glide.t0) / glide.dur;
      pos = mix(glide.from, glide.to, easeInOut(clamp(f, 0, 1)));
      if (f >= 1) {
        pos = glide.to;
        glide = null;
      }
    }
    if (drag?.moved) moving = true;

    // labels, and the room under the selected one, ease to where relayout() put them
    const f = 1 - Math.exp(-dt * 11);
    if (Math.abs(gapTo - gap) < 0.2) gap = gapTo;
    else {
      gap += (gapTo - gap) * (reduce ? 1 : f);
      moving = true;
    }
    G.gap = gap;
    for (const L of labels) {
      for (const key of ["ox", "oy", "ax", "ay", "a", "s"]) {
        const gap = L.t[key] - L[key];
        if (Math.abs(gap) < 0.004) L[key] = L.t[key];
        else {
          L[key] += gap * (reduce ? 1 : f);
          moving = true;
        }
      }
    }
    return moving;
  }

  // --- drawing ---------------------------------------------------------------------
  /** item i on screen now */
  function at(i) {
    const s = spot(i - pos, G);
    return { x: G.cx + (s.x - G.cx) * V.k, y: G.cy + (s.y - G.cy) * V.k, near: s.near };
  }
  // a post fades as it nears the horizon
  const fadeOf = (near) => smooth((near - 0.1) / 0.5);

  function labelBox(i, p) {
    const L = labels[i];
    const m = measure(i, L.t.s > 0.5);
    return { x: p.x + L.ox - L.ax * m.w, y: p.y + L.oy - L.ay * m.h, w: m.w, h: m.h };
  }

  function drawOverlay() {
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const look = LOOKS[uni];
    if (!hole || hole.lost) drawPlainHole(look);
    if (V.oa > 0.003 && items.length) {
      // the curve the posts sit on
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(${FAINT},${(0.11 * V.oa).toFixed(3)})`;
      ctx.beginPath();
      const end = Math.min(items.length - 1 - pos + 0.6, 16);
      for (let j = -5; j <= end; j += 0.1) {
        const s = spot(j, G);
        const x = G.cx + (s.x - G.cx) * V.k;
        const y = G.cy + (s.y - G.cy) * V.k;
        if (j === -5) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      for (let i = 0; i < items.length; i++) {
        const p = at(i);
        const a = fadeOf(p.near) * V.oa;
        if (a < 0.01 || p.x < -40 || p.x > W + 40 || p.y < -40 || p.y > H + 40) continue;
        const L = labels[i];
        // glow, dot, and the ring round the selected one
        ctx.globalAlpha = a * (0.14 + 0.1 * L.s + (hover === i ? 0.12 : 0));
        ctx.fillStyle = `rgb(${look.ui})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 8, 0, 7);
        ctx.fill();
        ctx.globalAlpha = a;
        ctx.fillStyle = `rgb(${INK})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.7, 0, 7);
        ctx.fill();
        if (L.s > 0.01) {
          ctx.globalAlpha = a * L.s;
          ctx.strokeStyle = `rgb(${look.ui})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 5 + 4.5 * L.s, 0, 7);
          ctx.stroke();
        }
        const la = L.a * a * V.gate;
        if (la > 0.01) {
          const align = L.t.ax;
          for (const sel of [false, true]) {
            const w = sel ? L.s : 1 - L.s;
            if (w < 0.01) continue;
            const m = measure(i, sel);
            ctx.globalAlpha = la * w;
            ctx.drawImage(
              sprite(i, sel, align),
              p.x + L.ox - L.ax * m.w - 2,
              p.y + L.oy - L.ay * m.h - 2,
              m.w + 4,
              m.h + 4,
            );
          }
        }
      }
      ctx.globalAlpha = 1;
      if (hover >= 0 && labels[hover].t.a === 0 && !trip) drawHoverLabel(hover);
    }
    if (o.perf) drawPerf();
  }

  // a post whose title has no room at rest shows it while pointed at
  function drawHoverLabel(i) {
    const p = at(i);
    const m = measure(i, false);
    const [b] = placeLabels([{ x: p.x, y: p.y, w: m.w, h: m.h }], bounds, [], [], {
      x: G.cx,
      y: G.cy,
    });
    if (!b) return;
    ctx.fillStyle = "rgba(5,4,7,.78)";
    ctx.beginPath();
    ctx.roundRect(b.x - 8, b.y - 5, b.w + 16, b.h + 6, 8);
    ctx.fill();
    ctx.drawImage(sprite(i, false, b.ax), b.x - 2, b.y - 2, m.w + 4, m.h + 4);
  }

  // without WebGL: a plain dark disc with a bright rim
  function drawPlainHole(look) {
    const r = G.shadow * Math.min(V.k, 40);
    ctx.globalAlpha = V.gain;
    for (let n = 5; n >= 1; n--) {
      ctx.strokeStyle = `rgba(${look.ui},${(0.5 / n / n).toFixed(3)})`;
      ctx.lineWidth = n * n * 1.2;
      ctx.beginPath();
      ctx.arc(G.cx, G.cy, r + n * 0.6, 0, 7);
      ctx.stroke();
    }
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(G.cx, G.cy, r, 0, 7);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // --- the shader's resolution -----------------------------------------------------
  // Render px per CSS px. It starts sharp and steps down whenever frames run late, and never
  // climbs back, so it settles instead of hunting.
  let ratio = o.scale ?? Math.min(1.5, devicePixelRatio || 1);
  const late = { sum: 0, n: 0, skip: 20 };
  function sizeHole() {
    hole?.resize(W, H, ratio);
    o.gl.style.width = `${W}px`;
    o.gl.style.height = `${H}px`;
  }
  let frameMs = 16.7;
  function govern(ms) {
    if (ms > 250) return; // the tab was away
    frameMs += (ms - frameMs) * 0.1;
    if (o.scale || !hole) return;
    if (late.skip > 0) return void late.skip--;
    late.sum += ms;
    if (++late.n < 24) return;
    const avg = late.sum / late.n;
    late.sum = late.n = 0;
    if (avg > 22 && ratio > 0.5) {
      ratio = Math.max(0.5, ratio * 0.8);
      late.skip = 12;
      sizeHole();
    }
  }
  function drawPerf() {
    ctx.font = "11px ui-monospace, monospace";
    ctx.fillStyle = "rgba(200,195,215,.7)";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(`${frameMs.toFixed(1)} ms  gl x${ratio.toFixed(2)}`, 14, H - 14);
  }

  // --- the loop --------------------------------------------------------------------
  let raf = 0;
  let alive = true;
  let last = 0;
  let drawn = 0;
  let dirty = true;
  const born = clock();

  function frame(ts) {
    raf = 0;
    if (!alive) return;
    const now = ts / 1000;
    if (last) govern((now - last) * 1000);
    const dt = last ? Math.min(0.1, now - last) : 0.016;
    last = now;
    const moving = step(clock(), dt);
    if (moving || dirty || o.perf) drawOverlay();
    // at rest only the gas moves: about thirty frames a second is enough for it
    if (hole && (moving || dirty || ts - drawn > 30)) {
      drawn = ts;
      hole.draw({
        cx: G.cx,
        cy: G.cy,
        shadow: G.shadow,
        dist: V.dist,
        zoom: V.zoom,
        win: V.win,
        gain: V.gain,
        warp: V.warp,
        time: reduce ? 0 : clock() - born,
        look: LOOKS[uni],
      });
    }
    dirty = false;
    // with reduced motion nothing turns, so the loop sleeps until something changes
    if (moving || !reduce) kick(false);
    else last = 0;
  }
  function kick(repaint = true) {
    if (repaint) dirty = true;
    if (!raf && alive) raf = requestAnimationFrame(frame);
  }

  // --- input -----------------------------------------------------------------------
  const local = (e) => {
    const r = stage.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  /** the post under the pointer: its dot, or its label */
  function hit(x, y) {
    if (trip || V.oa < 0.5) return -1;
    let best = -1;
    let bd = 20 * 20;
    for (let i = 0; i < items.length; i++) {
      const p = at(i);
      if (fadeOf(p.near) < 0.25) continue;
      const dd = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    }
    if (best >= 0) return best;
    for (let i = 0; i < items.length; i++) {
      if (labels[i].a < 0.5) continue;
      const b = labelBox(i, at(i));
      if (x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 4 && y <= b.y + b.h + 4) return i;
    }
    return -1;
  }

  const angleAt = (x, y) => Math.atan2((y - G.cy) / G.sy, (x - G.cx) / G.sx);
  const maxPos = () => Math.max(0, items.length - 1);

  function onDown(e) {
    if (e.button || trip) return;
    const [x, y] = local(e);
    stage.setPointerCapture?.(e.pointerId);
    clearTimeout(snapTimer);
    drag = { x, y, pos0: pos, a: angleAt(x, y), turned: 0, moved: false };
  }
  function onMove(e) {
    const [x, y] = local(e);
    if (!drag) {
      const h = hit(x, y);
      if (h !== hover) {
        hover = h;
        stage.style.cursor = h >= 0 ? "pointer" : "";
        kick();
      }
      return;
    }
    if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      glide = null;
      intro = null;
      rest();
      hover = -1;
    }
    let next;
    if (G.portrait) {
      // the curve runs down the screen: pulling up brings older posts in
      next = drag.pos0 + (drag.y - y) / (G.reach * 0.62);
    } else {
      // turn the curve about the hole
      const a = angleAt(x, y);
      let da = a - drag.a;
      if (da > Math.PI) da -= 2 * Math.PI;
      if (da < -Math.PI) da += 2 * Math.PI;
      drag.a = a;
      drag.turned += da;
      next = drag.pos0 - drag.turned / G.turn;
    }
    // past either end it gives a little, then springs back on release
    const over = next < 0 ? next : next > maxPos() ? next - maxPos() : 0;
    pos = clamp(next, 0, maxPos()) + over / (1 + Math.abs(over) * 2.5);
    const near = clamp(Math.round(pos), 0, maxPos());
    if (near !== cur && items.length) {
      cur = near;
      relayout();
      announce();
    }
    kick();
  }
  function onUp(e) {
    if (!drag) return;
    const was = drag;
    drag = null;
    stage.releasePointerCapture?.(e.pointerId);
    if (was.moved) return select(cur);
    const h = hit(was.x, was.y);
    if (h < 0) return;
    if (h === cur && Math.abs(pos - cur) < 0.05) o.onOpen(posts[items[h]].slug);
    else select(h);
  }
  function onWheel(e) {
    e.preventDefault();
    if (trip || !items.length) return;
    glide = null;
    if (intro) {
      intro = null;
      rest();
    }
    const delta =
      (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode ? 30 : 1);
    pos = clamp(pos + clamp(delta, -90, 90) / 240, -0.2, maxPos() + 0.2);
    const near = clamp(Math.round(pos), 0, maxPos());
    if (near !== cur) {
      cur = near;
      relayout();
      announce();
    }
    clearTimeout(snapTimer);
    snapTimer = setTimeout(() => select(cur), 140);
    kick();
  }
  function onLeave() {
    if (hover < 0) return;
    hover = -1;
    stage.style.cursor = "";
    kick();
  }
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? "")) return;
    if (document.querySelector("dialog[open]")) return;
    // further out is older
    if (e.key === "ArrowRight" || e.key === "ArrowDown") select(cur + 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") select(cur - 1);
    else if (e.key === "Enter" && cur >= 0 && !trip) o.onOpen(posts[items[cur]].slug);
    else if (/^[1-4]$/.test(e.key)) go(Number(e.key) - 1);
    else return;
    e.preventDefault();
  }

  // --- start -----------------------------------------------------------------------
  const startPost = Math.max(0, o.select ? posts.findIndex((p) => p.slug === o.select) : 0);
  const startLine = posts[startPost]?.lines[0] ?? 0;
  uni = startLine;

  const ro = new ResizeObserver(() => {
    resize();
    kick();
  });
  resize();
  enter(startLine, startPost);
  if (reduce) rest();
  else {
    intro = { t0: clock() };
    V.gain = V.oa = V.gate = 0;
    pos = items.length + 1.5;
  }
  ro.observe(stage);
  stage.addEventListener("pointerdown", onDown);
  stage.addEventListener("pointermove", onMove);
  stage.addEventListener("pointerup", onUp);
  stage.addEventListener("pointercancel", onUp);
  stage.addEventListener("pointerleave", onLeave);
  stage.addEventListener("wheel", onWheel, { passive: false });
  addEventListener("keydown", onKey);
  // labels are measured in Pretendard: lay them out again once it is in
  document.fonts?.ready.then(() => {
    if (!alive) return;
    dropSprites();
    relayout(true);
    kick();
  });
  o.onUniverse(startLine);
  announce();
  kick();

  return {
    /** fall through to another universe */
    goTo(line) {
      go(line);
    },
    setLang(l) {
      lang = l;
      names = o.names(l);
      dropSprites();
      relayout(true);
      kick();
    },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(snapTimer);
      ro.disconnect();
      dropSprites();
      hole?.destroy();
      cv.width = cv.height = 0;
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerup", onUp);
      stage.removeEventListener("pointercancel", onUp);
      stage.removeEventListener("pointerleave", onLeave);
      stage.removeEventListener("wheel", onWheel);
      removeEventListener("keydown", onKey);
    },
  };
}
