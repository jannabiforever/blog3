/* eslint-disable-next-line @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- canvas drawing code, kept untyped like the Penrose engine.
//
// The Feynman view of the home page, drawn in pencil on recycled paper. Each universe is a
// particle line running forward in time; each post is a vertex joined to its universes' lines by
// wavy propagators (see layout.ts). When the view appears it is written onto the canvas: the
// lines run forward in time and every propagator is drawn out from its line as the pencil
// reaches it, then the vertex is dotted and its title written beside it.
//
// Landscape screens run time left to right, portrait ones bottom to top. Nothing moves once the
// drawing is done, so the loop stops and only input repaints.

import { layout } from "./layout";

const FONT = '"Pretendard", system-ui, sans-serif';
const GRAPHITE = "48,46,52";
// a red pencil marks the selected post
const RED = "190,70,40";
const LINES = 4;
// px, for the pencil's own unsteadiness
const WOBBLE = 0.55;

/**
 * @param {object} o
 * @param {HTMLCanvasElement} o.canvas
 * @param {HTMLCanvasElement} o.paper drawn once per size, under the canvas
 * @param {number} [o.delay] seconds before the pencil starts (the paper is laid down first)
 * @param {HTMLElement} o.stage the full-size element around the canvas: it takes the input and sets the size
 * @param {{ slug: string, title: string, titleEn?: string, date: string, lines: number[] }[]} o.posts oldest first; lines are 0..3
 * @param {(lang: "ko" | "en") => string[]} o.names the universe lines' names
 * @param {"ko" | "en"} o.lang
 * @param {string | null} o.select slug to start on (the newest post when null)
 * @param {(slug: string) => void} o.onOpen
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
  const N = posts.length;
  const verts = layout(
    posts.map((p) => p.lines),
    LINES,
  );
  let lang = o.lang;
  let names = o.names(lang);
  const titleOf = (p) => (lang === "en" && p.titleEn) || p.title;

  let W = 0;
  let H = 0;
  let d = 1;
  let portrait = false;
  let step = 100;
  let gap = 100;
  let origin = [0, 0];
  let span = 0; // how much room the time axis has on screen
  let pan = 0;
  let panGoal = null;
  let panMax = 0;
  let strokes = [];
  let marks = []; // vertex and leg dots
  let labels = [];
  let grain = null;
  let end = 0; // when the writing is done
  let cur = N ? N - 1 : -1;
  if (o.select) {
    const i = posts.findIndex((p) => p.slug === o.select);
    if (i >= 0) cur = i;
  }

  // --- time -----------------------------------------------------------------------
  const t0 = performance.now();
  const delay = o.delay ?? 0;
  const clock = () => (reduce ? 1e6 : (performance.now() - t0) / 1000 - delay);
  let selBorn = -1e6;

  // --- geometry -------------------------------------------------------------------
  /** screen position (before panning) of time s on line coordinate q */
  const P = (s, q) =>
    portrait
      ? [origin[0] + q * gap, origin[1] - s * step]
      : [origin[0] + s * step, origin[1] + q * gap];
  const shift = () => (portrait ? [0, pan] : [-pan, 0]);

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
    const n = N + 1;
    if (portrait) {
      const top = 96;
      const bottom = 64;
      span = H - top - bottom;
      step = Math.min(150, Math.max(58, span / n));
      gap = Math.min(88, Math.max(50, W * 0.17));
      const len = n * step;
      origin = [W / 2 - 1.5 * gap, H - bottom - Math.max(0, (span - len) / 2)];
      panMax = Math.max(0, len - span);
    } else {
      const left = 104;
      const right = 56;
      span = W - left - right;
      step = Math.min(190, Math.max(76, span / n));
      gap = Math.min(118, Math.max(64, H * 0.15));
      const len = n * step;
      origin = [left + Math.max(0, (span - len) / 2), H / 2 - 1.5 * gap];
      panMax = Math.max(0, len - span);
    }
    pan = cur >= 0 ? centred(cur) : 0;
    panGoal = null;
    makeGrain();
    build();
    paint();
  }

  /** the pan that puts post i in the middle of the screen's time axis */
  function centred(i) {
    const [x, y] = P(verts[i].s, verts[i].q);
    const want = portrait ? H / 2 - y : x - W / 2;
    return clamp(want, 0, panMax);
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // --- the pencil -----------------------------------------------------------------
  // A seeded random per stroke, so a redraw (resize, language) keeps every line's shape.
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
   * retraces a line exactly). `from`..`to` is when it is drawn, in seconds of the intro.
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

  function drawStroke(s, T) {
    const f = s.to <= s.from ? (T >= s.to ? 1 : 0) : clamp((T - s.from) / (s.to - s.from), 0, 1);
    if (f <= 0) return;
    // the pencil eases in and out of each line
    const e = f < 1 ? f * f * (3 - 2 * f) : 1;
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
    }
  }

  const segment = (a, b, every = 3) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(2, Math.ceil(L / every));
    return Array.from({ length: n + 1 }, (_, i) => [
      a[0] + ((b[0] - a[0]) * i) / n,
      a[1] + ((b[1] - a[1]) * i) / n,
    ]);
  };

  /** a photon: a sine wave from a to b with whole half-waves, so it starts and ends on the line */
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

  // --- the drawing, in the order the pencil writes it -------------------------------
  // the time the pencil running along the lines reaches time step s
  let lineDur = 1;
  const reach = (s, k) => 0.12 + k * 0.07 + (clamp(s, 0, N + 1) / (N + 1)) * lineDur;

  function build() {
    lineDur = clamp(0.55 + 0.13 * N, 0.9, 1.9);
    strokes = [];
    marks = [];
    // the lines run a little past the first and last post, like legs going off the page
    for (let k = 0; k < LINES; k++) {
      const a = P(-0.1, k);
      const b = P(N + 1.1, k);
      strokes.push(stroke(segment(a, b), 11 + k * 97, reach(-0.1, k), reach(N + 1.1, k)));
      // an arrow halfway between each pair of neighbouring vertices on this line
      const at = [
        0,
        ...verts.flatMap((v) => v.legs.filter((l) => l.line === k).map((l) => l.s)),
        N + 1,
      ];
      at.sort((x, y) => x - y);
      for (let i = 1; i < at.length; i++) {
        if ((at[i] - at[i - 1]) * step < 44) continue;
        const m = (at[i] + at[i - 1]) / 2;
        const [x, y] = P(m, k);
        const tip = portrait ? [x, y - 4] : [x + 4, y];
        const back = portrait
          ? [
              [x - 4.5, y + 4],
              [x + 4.5, y + 4],
            ]
          : [
              [x - 4, y - 4.5],
              [x - 4, y + 4.5],
            ];
        const t = reach(m, k);
        strokes.push(
          stroke([back[0], tip, back[1]], 7 + k * 31 + i * 13, t, t + 0.12, { width: 1.1 }),
        );
      }
    }
    verts.forEach((v, i) => {
      const c = P(v.s, v.q);
      let done = 0;
      v.legs.forEach((l, k) => {
        const a = P(l.s, l.line);
        const from = reach(l.s, l.line) + 0.06 + k * 0.05;
        const to = from + 0.32;
        strokes.push(stroke(wave(a, c), 1000 + i * 17 + k * 5, from, to, { width: 1.05 }));
        marks.push({ c: a, r: 2, at: from });
        done = Math.max(done, to);
      });
      marks.push({ c, r: 3.3, at: done, post: i });
      v.done = done;
    });
    end = Math.max(reach(N + 1.1, LINES - 1), ...verts.map((v) => v.done + 0.5));
    placeLabels();
  }

  // --- labels ---------------------------------------------------------------------
  const TITLE = `500 13px ${FONT}`;
  const DATE = `400 10.5px ${FONT}`;

  /**
   * Every post's title and date beside its vertex where there is room: the selected one first,
   * then newest to oldest; a label that would cover another, or a vertex, is left out.
   */
  function placeLabels() {
    labels = [];
    if (!N) return;
    const dots = verts.map((v) => P(v.s, v.q));
    // points along every propagator: a label covering one would cut it
    const along = verts.flatMap((v, i) =>
      v.legs.flatMap((l) => {
        const a = P(l.s, l.line);
        return Array.from({ length: 9 }, (_, k) => [
          a[0] + ((dots[i][0] - a[0]) * k) / 8,
          a[1] + ((dots[i][1] - a[1]) * k) / 8,
        ]);
      }),
    );
    const boxes = [];
    const order = [cur, ...verts.map((_, i) => N - 1 - i).filter((i) => i !== cur)].filter(
      (i) => i >= 0,
    );
    for (const i of order) {
      const v = verts[i];
      const [x, y] = dots[i];
      ink.font = TITLE;
      // a narrow screen wraps a long title rather than run it off the edge
      const rows = wrap(titleOf(posts[i]), portrait ? W * 0.44 : 300);
      const tw = Math.max(...rows.map((r) => ink.measureText(r).width));
      ink.font = DATE;
      const w = Math.max(tw, ink.measureText(posts[i].date).width);
      const h = rows.length * 17 + 12;
      const line = v.legs[0].line;
      // a one-tag post's label goes on the side away from its line
      const away = v.legs.length === 1 ? Math.sign(v.q - line) : 0;
      const corners = [
        [x + 10, y - h - 6],
        [x + 10, y + 6],
        [x - 10 - w, y - h - 6],
        [x - 10 - w, y + 6],
      ];
      const sides = portrait
        ? [
            [x + 11, y - h / 2],
            [x - 11 - w, y - h / 2],
            [x - w / 2, y - 12 - h],
            [x - w / 2, y + 12],
          ]
        : away < 0
          ? [
              [x - w / 2, y - 12 - h],
              [x + 11, y - h / 2],
              [x - w / 2, y + 12],
            ]
          : away > 0
            ? [
                [x - w / 2, y + 12],
                [x + 11, y - h / 2],
                [x - w / 2, y - 12 - h],
              ]
            : [
                [x + 12, y - h / 2],
                [x - 12 - w, y - h / 2],
                [x - w / 2, y - 12 - h],
                [x - w / 2, y + 12],
              ];
      // the across-time axis doesn't pan, so a label must fit on screen along it
      const cands = [...sides, ...corners].map(([bx, by]) =>
        portrait ? [clamp(bx, 8, W - 8 - w), by] : [bx, clamp(by, 8, H - 8 - h)],
      );
      const free = (bx, by) =>
        !boxes.some(
          (b) => bx < b.x + b.w + 8 && bx + w + 8 > b.x && by < b.y + b.h && by + h > b.y,
        ) &&
        !dots.some(
          (p, j) =>
            j !== i && p[0] > bx - 6 && p[0] < bx + w + 6 && p[1] > by - 6 && p[1] < by + h + 6,
        ) &&
        !along.some(
          (p) => p[0] > bx - 7 && p[0] < bx + w + 7 && p[1] > by - 5 && p[1] < by + h + 5,
        );
      const spot = cands.find(([bx, by]) => free(bx, by)) ?? (i === cur ? cands[0] : null);
      if (!spot) continue;
      const box = { x: spot[0], y: spot[1], w, h, i, rows };
      boxes.push(box);
      labels.push(box);
    }
  }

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

  function drawLabels(T) {
    for (const b of labels) {
      const v = verts[b.i];
      const from = v.done + 0.02;
      const f = clamp((T - from) / 0.4, 0, 1);
      if (f <= 0) continue;
      const sel = b.i === cur;
      ink.save();
      // the lines stop short of the words, as they would around handwriting
      ink.globalCompositeOperation = "destination-out";
      ink.fillStyle = "rgba(0,0,0,.92)";
      ink.fillRect(b.x - 5, b.y - 3, (b.w + 10) * f, b.h + 4);
      ink.globalCompositeOperation = "source-over";
      // written left to right
      ink.beginPath();
      ink.rect(b.x - 2, b.y - 4, (b.w + 6) * f, b.h + 8);
      ink.clip();
      ink.textBaseline = "top";
      ink.font = TITLE;
      ink.fillStyle = sel ? "rgba(26,24,30,.95)" : "rgba(48,46,52,.74)";
      b.rows.forEach((r, k) => ink.fillText(r, b.x, b.y + k * 17));
      ink.font = DATE;
      ink.fillStyle = sel ? `rgba(${RED},.9)` : "rgba(70,66,70,.55)";
      ink.fillText(posts[b.i].date, b.x, b.y + b.rows.length * 17);
      ink.restore();
    }
  }

  function drawNames(T) {
    ink.font = `500 12px ${FONT}`;
    ink.textBaseline = "middle";
    for (let k = 0; k < LINES; k++) {
      const f = clamp((T - k * 0.07) / 0.35, 0, 1);
      if (f <= 0) continue;
      const [x, y] = P(-0.1, k);
      const w = ink.measureText(names[k]).width;
      const bx = portrait ? x - w / 2 : x - 14 - w;
      const by = portrait ? y + 20 : y;
      ink.save();
      ink.beginPath();
      ink.rect(bx - 2, by - 10, (w + 4) * f, 20);
      ink.clip();
      ink.fillStyle = "rgba(60,56,62,.7)";
      ink.fillText(names[k], bx, by);
      ink.restore();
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

  function paint() {
    const T = clock();
    ink.setTransform(d, 0, 0, d, 0, 0);
    ink.clearRect(0, 0, W, H);
    ink.lineCap = "round";
    ink.lineJoin = "round";
    const [ox, oy] = shift();
    ink.save();
    ink.translate(ox, oy);
    for (const s of strokes) drawStroke(s, T);
    for (const m of marks) {
      if (T < m.at) continue;
      const sel = m.post === cur && m.post !== undefined;
      ink.fillStyle = sel ? `rgba(${RED},.95)` : `rgba(${GRAPHITE},.8)`;
      ink.beginPath();
      ink.arc(m.c[0], m.c[1], m.r, 0, 6.283);
      ink.fill();
    }
    if (cur >= 0) {
      const v = verts[cur];
      const c = P(v.s, v.q);
      const from = Math.max(v.done, selBorn);
      drawStroke(
        stroke(loop(c, 11, 7 + cur), 5 + cur, from, from + 0.3, {
          color: RED,
          width: 1.3,
          alpha: 0.8,
        }),
        T,
      );
    }
    ink.restore();
    // paper grain lifts graphite off at random, the texture of a pencil line
    ink.save();
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.globalCompositeOperation = "destination-out";
    ink.fillStyle = grain;
    ink.fillRect(0, 0, inkCv.width, inkCv.height);
    ink.restore();
    drawNames(T - 0);
    ink.save();
    ink.translate(ox, oy);
    drawLabels(T);
    ink.restore();

    main.setTransform(1, 0, 0, 1, 0, 0);
    main.clearRect(0, 0, cv.width, cv.height);
    main.drawImage(inkCv, 0, 0);
  }

  // --- loop: only while something is being written or the view is sliding ----------
  let raf = 0;
  let alive = true;
  function kick() {
    if (!raf && alive) raf = requestAnimationFrame(frame);
  }
  function frame() {
    raf = 0;
    if (panGoal !== null) {
      pan += (panGoal - pan) * 0.2;
      if (Math.abs(panGoal - pan) < 0.5) {
        pan = panGoal;
        panGoal = null;
      }
    }
    paint();
    const T = clock();
    if (T < end || T < selBorn + 0.35 || panGoal !== null) kick();
  }

  // --- input ----------------------------------------------------------------------
  function select(i) {
    if (i < 0 || i >= N || i === cur) return;
    cur = i;
    selBorn = clock();
    placeLabels();
    const c = centred(i);
    const [x, y] = P(verts[i].s, verts[i].q);
    const at = portrait ? y + pan : x - pan;
    const size = portrait ? H : W;
    if (at < size * 0.2 || at > size * 0.8) panGoal = reduce ? null : c;
    if (reduce) pan = c;
    o.onLive(`${titleOf(posts[i])}, ${posts[i].date}`);
    kick();
  }

  function hit(px, py) {
    const [ox, oy] = shift();
    let best = -1;
    let bd = 22;
    verts.forEach((v, i) => {
      const [x, y] = P(v.s, v.q);
      const dd = Math.hypot(x + ox - px, y + oy - py);
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    });
    if (best >= 0) return best;
    // a written label is as good as its vertex
    for (const b of labels) {
      if (
        px >= b.x + ox - 4 &&
        px <= b.x + ox + b.w + 4 &&
        py >= b.y + oy - 4 &&
        py <= b.y + oy + b.h + 4
      )
        return b.i;
    }
    return -1;
  }

  let down = null;
  const local = (e) => {
    const r = stage.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  function onDown(e) {
    const [x, y] = local(e);
    down = { x, y, pan, moved: false, id: e.pointerId };
    stage.setPointerCapture?.(e.pointerId);
  }
  function onMove(e) {
    const [x, y] = local(e);
    if (!down) {
      stage.style.cursor = hit(x, y) >= 0 ? "pointer" : panMax > 0 ? "grab" : "default";
      return;
    }
    const dx = x - down.x;
    const dy = y - down.y;
    if (!down.moved && Math.hypot(dx, dy) < 6) return;
    down.moved = true;
    panGoal = null;
    pan = clamp(down.pan + (portrait ? dy : -dx), 0, panMax);
    kick();
  }
  function onUp(e) {
    if (!down) return;
    const was = down;
    down = null;
    if (was.moved || e.type === "pointercancel") return;
    const i = hit(...local(e));
    if (i < 0) return;
    if (i === cur) o.onOpen(posts[i].slug);
    else select(i);
  }
  function onWheel(e) {
    if (panMax <= 0) return;
    e.preventDefault();
    const delta = portrait
      ? -e.deltaY
      : Math.abs(e.deltaX) > Math.abs(e.deltaY)
        ? e.deltaX
        : e.deltaY;
    panGoal = null;
    pan = clamp(pan + delta, 0, panMax);
    kick();
  }
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = e.target?.tagName;
    if (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "BUTTON" ||
      tag === "A" ||
      e.target?.closest?.("dialog")
    )
      return;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") select(Math.min(N - 1, cur + 1));
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") select(Math.max(0, cur - 1));
    else if (e.key === "Enter" && cur >= 0) o.onOpen(posts[cur].slug);
    else return;
    e.preventDefault();
  }

  const ro = new ResizeObserver(() => {
    resize();
    kick();
  });
  ro.observe(stage);
  stage.addEventListener("pointerdown", onDown);
  stage.addEventListener("pointermove", onMove);
  stage.addEventListener("pointerup", onUp);
  stage.addEventListener("pointercancel", onUp);
  stage.addEventListener("wheel", onWheel, { passive: false });
  addEventListener("keydown", onKey);
  resize();
  if (cur >= 0) o.onLive(`${titleOf(posts[cur])}, ${posts[cur].date}`);
  kick();

  return {
    setLang(l) {
      lang = l;
      names = o.names(l);
      placeLabels();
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
