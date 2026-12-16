/* eslint-disable-next-line @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- canvas drawing code, ported from the design prototype; kept untyped on purpose.
//
// The home page: every post is an event in Minkowski spacetime (t = its date, x = a scatter),
// drawn on a conformally compactified Penrose diamond. Selecting a post boosts and translates the
// view so its neighbourhood keeps one shape; the grid, the light and the labels all bend with it.
//
// Main sits in the middle with one universe (category) beyond each edge. On Main a light cone
// follows the pointer and lights the newest posts of each universe that lie inside it. Switching
// universe is a fast flight through one spacetime; opening a post falls into its event (the
// photon ring grows over the screen) and then hands over to the post page.

import { H2, VIEW, mapF, place } from "./space";

const OUT = { U: 1, L: 2, R: 3, D: 4 };
const OPP = { U: "D", D: "U", L: "R", R: "L" };
// screen-edge normals: U = upper-right, R = lower-right, D = lower-left, L = upper-left
const NRM = {
  U: [0.7071, -0.7071],
  R: [0.7071, 0.7071],
  D: [-0.7071, 0.7071],
  L: [-0.7071, -0.7071],
};
const HOME = 0;
// the frame Main rests in
const MAIN = { t: 0, x: 0, eta: 0, s: 4 };
const STRANDS = [-1, -0.62, -0.3, 0, 0.3, 0.62, 1];
const FONT = '"Pretendard", system-ui, sans-serif';
// a strand's glow: its spread (px), and [extra width, share of the peak] for each halo stroke
const GLOW = 3;
const HALO = [
  [13, 0.15],
  [8, 0.4],
  [4, 0.38],
];

/**
 * @param {object} o
 * @param {HTMLCanvasElement} o.canvas
 * @param {HTMLElement} o.stage the full-size element around the canvas: it takes the input and sets the size
 * @param {boolean} [o.perf] show frame timings in the corner (the page's ?perf)
 * @param {string} o.title the site name, announced on Main
 * @param {{ slug: string, title: string, titleEn?: string, date: string, universe: number, home: boolean }[]} o.posts universe is 1..4; home marks the universe of the post's first tag
 * @param {(lang: "ko" | "en") => { names: string[], label: string }} o.strings
 * @param {"ko" | "en"} o.lang
 * @param {null | "guest" | "user" | "owner"} o.me who is looking (null until known)
 * @param {string | null} o.select slug to start on (falling back out of its event)
 * @param {(slug: string) => void} o.onOpen
 * @param {() => void} o.onWrite the owner pressed N
 * @param {(text: string) => void} o.onLive
 */
// iPhones report 3; past 2 the canvas costs more than twice the pixels for no visible gain
const dpr = () => Math.min(2, devicePixelRatio || 1);

export function createPenrose(o) {
  const cv = o.canvas;
  const stage = o.stage;
  const main = cv.getContext("2d");
  let ctx = main; // where the scene is painted: the screen, or the still layer
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let me = o.me;
  let S = o.strings(o.lang);
  let lang = o.lang;
  // a post's title in the reader's language, Korean when it has no English version
  const titleOf = (p) => (lang === "en" && p.titleEn) || p.title;

  // events per universe, oldest first (o.posts comes newest first)
  const ALL = [[]];
  for (let c = 1; c <= 4; c++) {
    const list = o.posts.filter((p) => p.universe === c).reverse();
    const ev = place(list.length, c);
    ALL.push(list.map((p, n) => ({ ...p, ...ev[n] })));
  }

  let posts = [];
  let st = { ...MAIN };
  let goal = { ...st };
  let cur = -1;
  let uni = 0;
  // the canvas is only the diamond's bounding square (W = H); SW x SH is the whole stage
  let W = 0;
  let H = 0;
  let SW = 0;
  let SH = 0;
  let D = 0;
  let k = 1;
  let cx = 0;
  let cy = 0;
  let hoverDir = null;
  const labelAt = {};
  let clock = 0;
  let hits = [];
  let beams = [];
  let trip = null;
  let small = [];
  let warp = null;
  const gO = { t: 0, x: 0 }; // grid origin, carried across a universe switch so the grid never jumps
  let dive = null;
  let drag = null;
  let ptr = null; // the pointer on the canvas, for Main's light cone
  let springing = false;
  let raf = 0;
  let last = 0;
  let alive = true;
  const vel = { t: 0, x: 0, eta: 0, s: 0 };

  const map = (t, x) => mapF(t, x, st);
  const px = (X, T) => [cx + X * k, cy - T * k];
  const catName = (c) => S.names[c];
  const params = [];
  for (let a = -1.565; a <= 1.565; a += 0.014) params.push(Math.tan(a) * 4);
  const PARAMS = Float64Array.from(params);

  function diamondPath() {
    ctx.beginPath();
    ctx.moveTo(...px(0, H2));
    ctx.lineTo(...px(H2, 0));
    ctx.lineTo(...px(0, -H2));
    ctx.lineTo(...px(-H2, 0));
    ctx.closePath();
  }

  // One lattice line: c is its fixed coordinate (as an offset from the view, in units of st.s) and
  // the other coordinate runs over PARAMS. Same points as mapF, without an array per point.
  function gridLine(c, constT, ee, ei, inv) {
    ctx.beginPath();
    for (let i = 0; i < PARAMS.length; i++) {
      const s = PARAMS[i] * inv;
      const dt = constT ? c : s;
      const dx = constT ? s : c;
      const U = Math.atan(ee * (dt - dx));
      const V = Math.atan(ei * (dt + dx));
      const a = cx + ((V - U) / 2) * k;
      const b = cy - ((V + U) / 2) * k;
      if (i) ctx.lineTo(a, b);
      else ctx.moveTo(a, b);
    }
    ctx.stroke();
  }

  const grain = document.createElement("canvas");
  grain.width = grain.height = 160;
  {
    const g = grain.getContext("2d");
    const im = g.createImageData(160, 160);
    for (let i = 0; i < im.data.length; i += 4) {
      const v = Math.random() * 255;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
      im.data[i + 3] = Math.random() < 0.5 ? 14 : 0;
    }
    g.putImageData(im, 0, 0);
  }
  const grainPattern = main.createPattern(grain, "repeat");
  const fade = (X, T) => {
    const r = (Math.abs(X) + Math.abs(T)) / H2;
    return Math.max(0, 1 - r * r);
  };
  const cl = (v) => Math.min(1, Math.max(0, v));
  const stars = Array.from({ length: 90 }, () => {
    const X = (Math.random() * 2 - 1) * H2;
    const T = (Math.random() * 2 - 1) * H2;
    // dim: how much of a star the vignette lets through, for when it is drawn over the still layer
    const dim = 1 - 0.92 * cl((Math.hypot(X, T) / H2 - 0.35) / 0.67);
    return { X, T, a: Math.random(), f: fade(X, T) * 0.5, dim };
  });
  function drawStars(over) {
    for (const s of stars) {
      const tw = 0.35 + 0.35 * Math.sin(clock * 0.8 + s.a * 20);
      ctx.fillStyle = `rgba(235,229,220,${(tw * s.f * (over ? s.dim : 1)).toFixed(3)})`;
      ctx.fillRect(cx + s.X * k, cy - s.T * k, 1.2, 1.2);
    }
  }

  // While nothing moves, everything but the twinkle, the ring's pulse and the grain is painted
  // once into this layer and copied to the screen each frame.
  const layer = document.createElement("canvas");
  const lctx = layer.getContext("2d");
  let layerKey = null;
  let gen = 0; // bumped whenever a texture or a string changes
  const settled = () =>
    !warp &&
    !trip &&
    !drag &&
    !dive &&
    !springing &&
    st.t === goal.t &&
    st.x === goal.x &&
    st.eta === goal.eta &&
    st.s === goal.s;
  const stillKey = () => `${st.t},${st.x},${st.eta},${st.s},${uni},${cur},${hoverDir},${gen}`;

  function resize() {
    const r = stage.getBoundingClientRect();
    const d = dpr();
    if (r.width === SW && r.height === SH && d === D) return;
    SW = r.width;
    SH = r.height;
    D = d;
    W = H = Math.min(SW, SH);
    cv.style.width = cv.style.height = `${W}px`;
    for (const c of [cv, layer]) c.width = c.height = Math.round(W * d);
    main.setTransform(d, 0, 0, d, 0, 0);
    lctx.setTransform(d, 0, 0, d, 0, 0);
    sizeDive();
    dropLabels();
    // on a phone the diamond is limited by the width: let it run nearly edge to edge
    const m = Math.min(W, H) < 640 ? 6 : 50;
    k = (Math.min(W, H) / 2 - m) / H2;
    cx = W / 2;
    cy = H / 2;
    buildMain();
    buildSmall();
    draw();
  }

  // --- drawing ----------------------------------------------------------------
  function draw() {
    if (!W) return;
    const t0 = o.perf ? performance.now() : 0;
    main.clearRect(0, 0, W, H);
    if (settled()) {
      const key = stillKey();
      if (key !== layerKey) {
        ctx = lctx;
        ctx.clearRect(0, 0, W, H);
        scene(true);
        ctx = main;
        layerKey = key;
      }
      ctx.drawImage(layer, 0, 0, W, H);
      drawStars(true);
      if (cur >= 0) ring(...px(...map(posts[cur].t, posts[cur].x)), 1);
    } else {
      layerKey = null;
      scene(false);
    }

    if (uni === HOME) paintMain();
    else coneMoving = false;

    // film grain
    const ox = (clock * 37) % 160;
    const oy = (clock * 23) % 160;
    ctx.save();
    diamondPath();
    ctx.clip();
    ctx.translate(-ox, -oy);
    ctx.fillStyle = grainPattern;
    ctx.fillRect(ox, oy, W, H);
    ctx.restore();
    drawDive();
    if (o.perf) drawPerf(performance.now() - t0);
  }

  // the selected post's photon ring around its dark core; it breathes, so it is never in the layer
  function ring(a, b, lv) {
    const pulse = (1 + 0.06 * Math.sin(clock * 2)) * (0.6 + 0.4 * lv);
    ctx.globalAlpha = lv;
    ctx.strokeStyle = "rgba(255,190,130,.9)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(a, b, 9 * pulse, 0, 7);
    ctx.stroke();
    ctx.fillStyle = "#050407";
    ctx.beginPath();
    ctx.arc(a, b, 6.5 * pulse, 0, 7);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,154,77,.25)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(a, b, 18 * pulse, 0, 7);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Everything inside and on the diamond. With still = true it leaves out what keeps moving at
  // rest (stars, the ring), which draw() adds over the layer.
  function scene(still) {
    ctx.save();
    diamondPath();
    ctx.clip();
    const bgG = ctx.createRadialGradient(cx, cy, 0, cx, cy, k * H2);
    bgG.addColorStop(0, "#17111c");
    bgG.addColorStop(0.6, "#0a080d");
    bgG.addColorStop(1, "#020203");
    ctx.fillStyle = bgG;
    ctx.fillRect(0, 0, W, H);
    // faint stars, fixed in compactified space (they are "at infinity")
    if (!still) drawStars(false);
    // a uniform lattice in (t,x): it looks the same wherever the view is, so flights never thin it out
    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 0.8;
    {
      const R2 = st.s * 40;
      const DT = 1;
      const DX = 0.7;
      const ee = Math.exp(st.eta);
      const ei = 1 / ee;
      const inv = 1 / st.s;
      // far lines are thinned (every 3rd, 6th, 12th...); they sit squeezed at the edge anyway
      const keep = (n, d) => {
        if (d <= 3 * st.s) return true;
        const m = 3 * Math.pow(2, Math.floor(Math.log2(d / (3 * st.s))));
        return n % m === 0;
      };
      for (
        let n = Math.ceil((st.t - gO.t - R2) / DT);
        n <= Math.floor((st.t - gO.t + R2) / DT);
        n++
      ) {
        const tt = gO.t + n * DT;
        if (!keep(n, Math.abs(tt - st.t))) continue;
        ctx.strokeStyle = n % 3 === 0 ? "rgba(150,170,255,.24)" : "rgba(150,170,255,.10)";
        gridLine((tt - st.t) * inv, true, ee, ei, inv);
      }
      for (
        let j = Math.ceil((st.x - gO.x - R2) / DX);
        j <= Math.floor((st.x - gO.x + R2) / DX);
        j++
      ) {
        const xx = gO.x + j * DX;
        if (!keep(j, Math.abs(xx - st.x))) continue;
        ctx.strokeStyle = j % 2 === 0 ? "rgba(150,170,255,.24)" : "rgba(150,170,255,.10)";
        gridLine((xx - st.x) * inv, false, ee, ei, inv);
      }
    }
    ctx.globalCompositeOperation = "source-over";
    const vg = ctx.createRadialGradient(cx, cy, k * H2 * 0.35, cx, cy, k * H2 * 1.02);
    vg.addColorStop(0, "rgba(2,2,3,0)");
    vg.addColorStop(1, "rgba(2,2,3,.92)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
    drawBeams();
    ctx.restore();

    // the boundary at infinity
    const eg = ctx.createLinearGradient(cx, cy + k * H2, cx, cy - k * H2);
    eg.addColorStop(0, "rgba(150,170,255,.10)");
    eg.addColorStop(0.5, "rgba(150,170,255,.22)");
    eg.addColorStop(1, "rgba(150,170,255,.28)");
    ctx.strokeStyle = eg;
    ctx.lineWidth = 1;
    diamondPath();
    ctx.stroke();

    // posts: glowing events; the selected one is a photon ring around a dark core
    hits = [];
    for (const p of cur < 0 ? [] : [posts[cur], ...posts.filter((q) => q.i !== cur)]) {
      const [X, T] = map(p.t, p.x);
      const [a, b] = px(X, T);
      const lv = lit(p.i);
      const fd = 0.25 + 0.75 * fade(X, T);
      if (lv < 1) {
        const R = 12;
        const gg = ctx.createRadialGradient(a, b, 0, a, b, R);
        gg.addColorStop(0, `rgba(220,225,255,${(0.35 * fd * (1 - lv)).toFixed(3)})`);
        gg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.arc(a, b, R, 0, 7);
        ctx.fill();
        ctx.fillStyle = `rgba(240,240,255,${(0.9 * fd * (1 - lv)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(a, b, 2.4, 0, 7);
        ctx.fill();
      }
      if (lv > 0) {
        const R = 12 + 22 * lv;
        const gg = ctx.createRadialGradient(a, b, 0, a, b, R);
        gg.addColorStop(0, `rgba(255,170,100,${(0.55 * lv).toFixed(3)})`);
        gg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.arc(a, b, R, 0, 7);
        ctx.fill();
        if (!still) ring(a, b, lv);
      }
      hits.push([a, b, p.i]);
    }
    if (uni !== HOME) drawLabels();

    // neighbouring universes, written along each edge
    ctx.font = `500 13px ${FONT}`;
    ctx.letterSpacing = "0.08em";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const d in labelAt) delete labelAt[d];
    for (const d in NRM) {
      if (face[d] == null) continue;
      const [nx, ny] = NRM[d];
      const m = (k * H2) / Math.SQRT2 - 20;
      labelAt[d] = [cx + nx * m, cy + ny * m];
      ctx.save();
      ctx.translate(cx + nx * m, cy + ny * m);
      ctx.rotate(d === "U" || d === "D" ? Math.PI / 4 : -Math.PI / 4);
      const ea = warp
        ? warp.phase
          ? Math.min(1, (clock - warp.born) / 0.5)
          : Math.max(0, 1 - (clock - warp.born) / 0.3)
        : 1;
      ctx.globalAlpha = ea;
      ctx.fillStyle = hoverDir === d ? "#ffb47a" : "rgba(200,195,215,.6)";
      ctx.fillText(catName(face[d]), 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.letterSpacing = "0px";
    ctx.textBaseline = "alphabetic";
  }

  // the camera rides the central strand's head, so the world translates with the light source
  const tripP = () => {
    const hd = cl((clock - trip.born - 0.045) / 1.0);
    return 1 - Math.pow(1 - hd, 2.4);
  };
  // the new post lights up only when the light arrives; the old one goes dark as it leaves
  function lit(i) {
    if (!trip) return i === cur ? 1 : 0;
    const e = clock - trip.born;
    if (i === cur) return cl((e - 0.9) / 0.35);
    if (i === trip.ai) return Math.max(0, 1 - e / 0.3);
    return 0;
  }

  // From the old post to the new one, several strands of light travel along curves defined in
  // (t,x), so every strand bends with the same conformal squeeze as the grid.
  function drawBeams() {
    if (!beams.length) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    for (const bm of beams) {
      const A = posts[bm.a];
      const B = posts[bm.b];
      if (!A || !B) continue;
      const dt = B.t - A.t;
      const dx = B.x - A.x;
      const L = Math.hypot(dt, dx) || 1;
      const nt = -dx / L;
      const nx = dt / L;
      STRANDS.forEach((off, si) => {
        const age = clock - bm.born - Math.abs(off) * 0.12 - si * 0.015;
        const hd = cl(age / 1.0);
        const he = 1 - Math.pow(1 - hd, 2.4);
        const tl = cl((age - 0.28) / 1.0);
        const te = 1 - Math.pow(1 - tl, 2.4);
        if (te >= 1 || he <= 0) return;
        const bow = off * L * 0.38 * (1 + 0.15 * Math.sin(si * 2.1));
        const ct = (A.t + B.t) / 2 + nt * bow;
        const cx2 = (A.x + B.x) / 2 + nx * bow;
        const at = (u) => {
          const m = 1 - u;
          return [
            m * m * A.t + 2 * m * u * ct + u * u * B.t,
            m * m * A.x + 2 * m * u * cx2 + u * u * B.x,
          ];
        };
        const pts = [];
        const n = 28;
        for (let i = 0; i <= n; i++) {
          const u = te + ((he - te) * i) / n;
          pts.push(px(...map(...at(u))));
        }
        const [h0, h1] = pts[pts.length - 1];
        const [t0, t1] = pts[0];
        const gr = ctx.createLinearGradient(t0, t1, h0, h1);
        const w = 1 - Math.abs(off) * 0.45;
        gr.addColorStop(0, "rgba(255,154,77,0)");
        gr.addColorStop(1, `rgba(255,205,160,${(0.85 * w).toFixed(3)})`);
        const lw = 1.1 + 0.9 * w;
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
        // the glow: three wider, fainter strokes that add up to a soft falloff around the strand
        // (a shadowBlur here costs a full blur per strand per frame)
        const peak = (0.85 * w * 0.9 * lw) / (GLOW * 2.5066);
        for (const [gw, ga] of HALO) {
          const gg = ctx.createLinearGradient(t0, t1, h0, h1);
          gg.addColorStop(0, "rgba(255,154,77,0)");
          gg.addColorStop(1, `rgba(255,154,77,${(peak * ga).toFixed(4)})`);
          ctx.strokeStyle = gg;
          ctx.lineWidth = lw + gw;
          ctx.stroke();
        }
        ctx.strokeStyle = gr;
        ctx.lineWidth = lw;
        ctx.stroke();
        if (hd < 1) {
          const g = ctx.createRadialGradient(h0, h1, 0, h0, h1, 9);
          g.addColorStop(0, `rgba(255,225,190,${(0.9 * w).toFixed(3)})`);
          g.addColorStop(1, "rgba(255,154,77,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(h0, h1, 9, 0, 7);
          ctx.fill();
        }
      });
    }
    // arrival flash as the strands converge
    for (const bm of beams) {
      const B = posts[bm.b];
      if (!B) continue;
      const f = (clock - bm.born - 0.85) / 0.6;
      if (f <= 0 || f >= 1) continue;
      const [a, b] = px(...map(B.t, B.x));
      const r = 14 + 40 * f;
      const g = ctx.createRadialGradient(a, b, 0, a, b, r);
      g.addColorStop(0, `rgba(255,200,150,${(0.5 * (1 - f)).toFixed(3)})`);
      g.addColorStop(1, "rgba(255,154,77,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(a, b, r, 0, 7);
      ctx.fill();
    }
    beams = beams.filter((bm) => clock - bm.born < 2);
    ctx.restore();
  }

  // --- text glued to spacetime --------------------------------------------------
  // A texture is cut into a triangle mesh; each vertex gets fixed (t,x) by inverting the map in
  // frame F (where the text reads flat). Drawn with the live frame, it bends with the grid.
  function tri(img, d, s0, s1, s2, p0, p1, p2) {
    const [x0, y0] = s0;
    const [x1, y1] = s1;
    const [x2, y2] = s2;
    const [u0, v0] = p0;
    const [u1, v1] = p1;
    const [u2, v2] = p2;
    const den = x0 * (y2 - y1) - x1 * y2 + x2 * y1 + (x1 - x2) * y0;
    if (!den) return;
    const a = -(y0 * (u2 - u1) - y1 * u2 + y2 * u1 + (y1 - y2) * u0) / den;
    const b = (y1 * v2 + y0 * (v1 - v2) - y2 * v1 + (y2 - y1) * v0) / den;
    const c = (x0 * (u2 - u1) - x1 * u2 + x2 * u1 + (x1 - x2) * u0) / den;
    const dd = -(x1 * v2 + x0 * (v1 - v2) - x2 * v1 + (x2 - x1) * v0) / den;
    const e =
      (x0 * (y2 * u1 - y1 * u2) + y0 * (x1 * u2 - x2 * u1) + (x2 * y1 - x1 * y2) * u0) / den;
    const f =
      (x0 * (y2 * v1 - y1 * v2) + y0 * (x1 * v2 - x2 * v1) + (x2 * y1 - x1 * y2) * v0) / den;
    ctx.save();
    // grow each triangle a hair so the seams between them don't show
    const mx = (u0 + u1 + u2) / 3;
    const my = (v0 + v1 + v2) / 3;
    ctx.beginPath();
    for (const [qx, qy] of [p0, p1, p2]) {
      const ddx = qx - mx;
      const ddy = qy - my;
      const l = Math.hypot(ddx, ddy) || 1;
      ctx.lineTo(qx + (ddx / l) * 0.6, qy + (ddy / l) * 0.6);
    }
    ctx.closePath();
    ctx.clip();
    ctx.transform(a, b, c, dd, e, f);
    ctx.drawImage(img, 0, 0, img.width / d, img.height / d);
    ctx.restore();
  }

  function meshFor(tex, w, h, ox0, oy0, F, NX, NY) {
    const v = [];
    for (let j = 0; j <= NY; j++)
      for (let i = 0; i <= NX; i++) {
        const sx = (i / NX) * w;
        const sy = (j / NY) * h;
        let X = (ox0 + sx) / k;
        let T = -(oy0 + sy) / k;
        const m = Math.abs(X) + Math.abs(T);
        const lim = H2 * 0.985;
        if (m > lim) {
          X *= lim / m;
          T *= lim / m;
        }
        const u = Math.tan(T - X) * Math.exp(-F.eta) * F.s;
        const vv = Math.tan(T + X) * Math.exp(F.eta) * F.s;
        v.push({ sx, sy, t: F.t + (u + vv) / 2, x: F.x + (vv - u) / 2 });
      }
    return { tex, w, h, ox0, oy0, NX, NY, d: dpr(), v };
  }

  // A label's picture depends only on its words and the screen, not on the view: it is laid out
  // once per post and drawn the first time the label is actually seen.
  const faces = new Map();
  function dropLabels() {
    for (const L of faces.values()) {
      if (L.tex) L.tex.width = L.tex.height = 0; // give the pixels back now, not at the next GC
      L.tex = null;
    }
    faces.clear();
  }
  function faceOf(p) {
    const meta = `${catName(uni)} · ${p.date.replaceAll("-", ".")}`;
    const id = `${p.slug}\n${meta}`;
    let L = faces.get(id);
    if (L) return L;
    const tf = `600 17px ${FONT}`;
    const mf = `12px ${FONT}`;
    // a long title wraps on a narrow screen instead of running off it
    main.font = tf;
    const maxW = Math.min(SW - 16, Math.max(170, SW * 0.5));
    const lines = [];
    for (const word of titleOf(p).split(" ")) {
      const last = lines.length - 1;
      const joined = last < 0 ? word : `${lines[last]} ${word}`;
      if (last >= 0 && main.measureText(joined).width <= maxW) lines[last] = joined;
      else lines.push(word);
    }
    let tw = Math.max(...lines.map((l) => main.measureText(l).width));
    main.font = mf;
    tw = Math.max(tw, main.measureText(meta).width);
    const pad = 4;
    const lh = 22;
    L = { tf, mf, meta, lines, tw, pad, lh, tex: null };
    L.w = Math.ceil(tw) + pad * 2;
    L.h = 46 + (lines.length - 1) * lh;
    faces.set(id, L);
    return L;
  }
  function texOf(M) {
    const L = M.face;
    if (!L) return M.tex;
    if (L.tex) return L.tex;
    const d = dpr();
    const c = document.createElement("canvas");
    const g = c.getContext("2d");
    c.width = L.w * d;
    c.height = L.h * d;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.textBaseline = "middle";
    g.font = L.tf;
    g.fillStyle = "#f3ece2";
    L.lines.forEach((l, i) => g.fillText(l, L.pad, 12 + i * L.lh));
    g.font = L.mf;
    g.fillStyle = "rgba(200,195,205,.75)";
    g.fillText(L.meta, L.pad, 32 + (L.lines.length - 1) * L.lh);
    return (L.tex = c);
  }

  function drawCells(M, P, fn) {
    const { NX, NY, d, v } = M;
    const tex = texOf(M);
    const Sx = (n) => [v[n].sx, v[n].sy];
    for (let i = 0; i < NX; i++) {
      let u = (i + 0.5) / NX;
      if (M.flip) u = 1 - u;
      const al = fn ? fn(u) : 1;
      if (al <= 0.01) continue;
      ctx.globalAlpha = al;
      for (let j = 0; j < NY; j++) {
        const a = j * (NX + 1) + i;
        const b = a + 1;
        const c = a + NX + 1;
        const e = c + 1;
        tri(tex, d, Sx(a), Sx(b), Sx(e), P[a], P[b], P[e]);
        tri(tex, d, Sx(a), Sx(e), Sx(c), P[a], P[e], P[c]);
      }
    }
    ctx.globalAlpha = 1;
  }

  // Every post carries a full label (title, category and date), built for the frame the view
  // settles into. It shows only near the middle; the selected one is bright.
  function labelMesh(p, F) {
    const [X, T] = mapF(p.t, p.x, F);
    const a = X * k;
    const b = -T * k;
    const L = faceOf(p);
    const { lines, tw, pad, lh, w, h } = L;
    const off = 22;
    let lx = a + off;
    let ly = b - 9;
    // room is judged against the screen, whose middle is the diamond's
    const mid = SW / 2;
    if (mid + lx + tw > SW - 8) {
      lx = a - off - tw;
      if (mid + lx < 8) {
        // neither side has room: center it above the dot
        lx = Math.min(Math.max(a - tw / 2, 8 - mid), SW - 8 - tw - mid);
        ly = b - 34 - (lines.length - 1) * lh;
      }
    }
    const M = meshFor(
      null,
      w,
      h,
      lx - pad,
      ly - 12,
      F,
      Math.max(4, Math.ceil(w / 14)),
      4 + (lines.length - 1) * 2,
    );
    M.face = L;
    M.pi = p.i;
    M.flip = lx < a;
    M.ax = a;
    M.ay = b;
    return M;
  }

  function buildSmall() {
    small = [];
    if (uni === HOME || cur < 0 || !W) return;
    const F = { ...goal };
    for (const p of posts) small.push(labelMesh(p, F));
    gen++;
  }

  function drawLabels() {
    ctx.save();
    diamondPath();
    ctx.clip();
    // as the light leaves, the old label's brightness drains into its dot; the new one kindles
    // outward from its dot when the light arrives
    const e = trip ? clock - trip.born : 0;
    const g = 1.3 * cl(e / 0.5);
    const r = 1.3 * cl((e - 0.9) / 0.55);
    const dim = 0.42;
    for (const M of small) {
      const p = posts[M.pi];
      if (!p) continue;
      const [X, T] = map(p.t, p.x);
      const vis = cl((0.62 - Math.hypot(X, T)) / 0.22) * (0.3 + 0.7 * fade(X, T));
      if (vis <= 0.01) continue;
      let fn;
      if (trip && M.pi === cur) fn = (u) => vis * (dim + (1 - dim) * cl((r - u) / 0.3));
      else if (trip && M.pi === trip.ai)
        fn = (u) => vis * (dim + (1 - dim) * cl((1 - g - u) / 0.3 + 1));
      else {
        const al = vis * (M.pi === cur ? 1 : dim);
        fn = () => al;
      }
      const Mo = trip && trip.prevSmall.get(M.pi);
      if (trip && Mo && Mo.flip === M.flip && Mo.NX === M.NX && Mo.NY === M.NY) {
        // morph from where it lay flat in the old view to where it lies flat in the new one
        const q = tripP();
        const P = M.v.map((pt, n) => {
          const old = Mo.v[n];
          const [a0, b0] = px(...map(old.t, old.x));
          const [a1, b1] = px(...map(pt.t, pt.x));
          return [a0 + (a1 - a0) * q, b0 + (b1 - b0) * q];
        });
        drawCells(M, P, fn);
      } else if (trip) {
        drawCells(
          M,
          M.v.map((pt) => px(...map(pt.t, pt.x))),
          fn,
        );
      } else {
        // at rest and while dragging, a label rides its dot flat
        const [a, b] = px(X, T);
        ctx.globalAlpha = fn(0);
        ctx.drawImage(texOf(M), a + M.ox0 - M.ax, b + M.oy0 - M.ay, M.w, M.h);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }

  // --- Main: a light cone and the posts inside it -------------------------------
  // The newest posts of each universe sit on Main, toward that universe's edge, each post once. A light cone opens
  // from the pointer (from Main's centre when there is none). The posts inside it, the ones a
  // signal from there could reach or could have come from, light up, and the nearest is named.

  // where a universe's posts sit, newest first: [along its edge's normal, across it], as shares
  // of the distance from the centre to that edge
  const SLOT = [
    [0.36, -0.3],
    [0.54, 0.24],
    [0.68, -0.1],
  ];
  let dots = [];
  const apex = { x: 0, y: 0, set: false };
  let coneMoving = false;
  let coneAt = 0;

  // A point given in px from the centre, as it lies while Main is at rest, becomes an event: drawn
  // through the live map it bends with the grid and springs back with it.
  function restEvent(a, b) {
    const lim = Math.PI / 2 - 0.02;
    const pin = (q) => Math.max(-lim, Math.min(lim, q));
    const u = Math.tan(pin((-b - a) / k));
    const v = Math.tan(pin((-b + a) / k));
    return { t: ((u + v) / 2) * MAIN.s, x: ((v - u) / 2) * MAIN.s };
  }

  function buildMain() {
    if (!W) return;
    const R = (k * H2) / Math.SQRT2;
    const old = new Map(dots.map((d) => [`${d.c} ${d.post.slug}`, d]));
    dots = [];
    for (let c = 1; c <= 4; c++) {
      const dir = Object.keys(OUT).find((key) => OUT[key] === c);
      const [nx, ny] = NRM[dir];
      // a post with several tags is in each of their universes, but on Main only in its home
      const mine = [];
      for (let i = ALL[c].length - 1; i >= 0 && mine.length < SLOT.length; i--)
        if (ALL[c][i].home) mine.push(i);
      SLOT.forEach(([p, q], n) => {
        const i = mine[n];
        if (i === undefined) return;
        const was = old.get(`${c} ${ALL[c][i].slug}`);
        dots.push({
          e: restEvent(R * (p * nx - q * ny), R * (p * ny + q * nx)),
          post: ALL[c][i],
          i,
          c,
          dir,
          lit: was ? was.lit : 0,
          named: was ? was.named : 0,
        });
      });
    }
  }

  // the post on Main under the pointer, if any
  function mainHit() {
    if (uni !== HOME || warp || !ptr) return null;
    let best = null;
    let bd = 22;
    for (const d of dots) {
      const [a, b] = px(...map(d.e.t, d.e.x));
      const q = Math.hypot(a - ptr.x, b - ptr.y);
      if (q < bd) {
        bd = q;
        best = d;
      }
    }
    return best;
  }

  // a soft round glow with a Gaussian falloff (a two-stop gradient ends in a visible edge)
  function halo(a, b, r, rgb, al) {
    const g = ctx.createRadialGradient(a, b, 0, a, b, r);
    for (let i = 0; i <= 8; i++) {
      const q = i / 8;
      const f = (Math.exp(-4.2 * q * q) - 0.015) / 0.985;
      g.addColorStop(q, `rgba(${rgb},${Math.max(0, al * f).toFixed(4)})`);
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(a, b, r, 0, 7);
    ctx.fill();
  }

  // a null ray from the apex: bright there, gone by its far end, with the beams' soft glow
  function ray(dx, dy, len, al, rgb, glowRgb) {
    const a = apex.x + dx * len;
    const b = apex.y + dy * len;
    ctx.beginPath();
    ctx.moveTo(a, b);
    ctx.lineTo(apex.x, apex.y);
    const lw = 1.1;
    const peak = (al * 0.9 * lw) / (GLOW * 2.5066);
    for (const [gw, ga] of HALO) {
      const gg = ctx.createLinearGradient(a, b, apex.x, apex.y);
      gg.addColorStop(0, `rgba(${glowRgb},0)`);
      gg.addColorStop(1, `rgba(${glowRgb},${(peak * ga).toFixed(4)})`);
      ctx.strokeStyle = gg;
      ctx.lineWidth = lw + gw;
      ctx.stroke();
    }
    const gr = ctx.createLinearGradient(a, b, apex.x, apex.y);
    gr.addColorStop(0, `rgba(${rgb},0)`);
    gr.addColorStop(1, `rgba(${rgb},${al})`);
    ctx.strokeStyle = gr;
    ctx.lineWidth = lw;
    ctx.stroke();
  }

  // Painted every frame over the still layer: the cone follows the pointer, so it is never cached.
  function paintMain() {
    const dt = Math.min(0.1, Math.max(0, clock - coneAt));
    coneAt = clock;
    const toward = (from, to, rate) =>
      reduce ? to : from + (to - from) * (1 - Math.pow(rate, dt));
    // leaving Main, the cone is gone as the flight starts; arriving, it comes up as the view lands
    const show = warp
      ? warp.phase
        ? cl((clock - warp.born) / 0.6)
        : cl(1 - (clock - warp.born) / 0.2)
      : 1;

    // the apex: the pointer while it is over the diamond (kept a little inside the rim), Main's
    // centre when there is none or it is outside
    let [tx, ty] = px(...map(MAIN.t, MAIN.x));
    if (ptr) {
      // 1 on the rim
      const m = (Math.abs(ptr.x - cx) + Math.abs(ptr.y - cy)) / (k * H2);
      if (m <= 1) {
        const f = Math.min(1, 0.9 / m);
        tx = cx + (ptr.x - cx) * f;
        ty = cy + (ptr.y - cy) * f;
      }
    }
    if (!apex.set) {
      apex.x = tx;
      apex.y = ty;
      apex.set = true;
    }
    apex.x = toward(apex.x, tx, 0.00002);
    apex.y = toward(apex.y, ty, 0.00002);
    coneMoving = Math.abs(apex.x - tx) + Math.abs(apex.y - ty) > 0.3;

    ctx.save();
    diamondPath();
    ctx.clip();
    ctx.globalAlpha = show;
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    // the future above (the photon ring's orange), the past below (the grid's blue)
    const far = k * H2 * 2.2;
    for (const [sgn, rgb, al] of [
      [-1, "255,176,120", 0.15],
      [1, "150,170,255", 0.08],
    ]) {
      const g = ctx.createRadialGradient(apex.x, apex.y, 0, apex.x, apex.y, k * H2 * 1.3);
      g.addColorStop(0, `rgba(${rgb},${al})`);
      g.addColorStop(0.45, `rgba(${rgb},${(al * 0.42).toFixed(3)})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(apex.x, apex.y);
      ctx.lineTo(apex.x - far, apex.y + sgn * far);
      ctx.lineTo(apex.x + far, apex.y + sgn * far);
      ctx.closePath();
      ctx.fill();
    }
    // null rays stay at 45 degrees whatever the view does
    const len = k * H2 * 1.25;
    for (const dx of [-1, 1]) {
      ray(dx, -1, len, 0.75, "255,205,160", "255,154,77");
      ray(dx, 1, len, 0.4, "190,200,255", "150,170,255");
    }
    halo(apex.x, apex.y, 18, "255,215,180", 0.7);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#fff1e0";
    ctx.beginPath();
    ctx.arc(apex.x, apex.y, 2.2, 0, 7);
    ctx.fill();

    // posts: timelike from the apex (inside either cone) light up, the rest stay dim
    const at = dots.map((d) => px(...map(d.e.t, d.e.x)));
    let focus = null;
    let fd = Infinity;
    dots.forEach((d, n) => {
      const [a, b] = at[n];
      const inside = Math.abs(b - apex.y) > Math.abs(a - apex.x) + 1;
      d.lit = toward(d.lit, inside ? 1 : 0, 0.0005);
      if (Math.abs(d.lit - (inside ? 1 : 0)) > 0.01) coneMoving = true;
      const q = Math.hypot(a - apex.x, b - apex.y);
      if (inside && q < fd) {
        fd = q;
        focus = d;
      }
    });
    dots.forEach((d, n) => {
      const [a, b] = at[n];
      const dim = 0.42 * (0.3 + 0.7 * fade((a - cx) / k, (cy - b) / k)) * (1 - d.lit);
      if (dim > 0.005) {
        halo(a, b, 12, "220,225,255", 0.35 * dim);
        ctx.fillStyle = `rgba(240,240,255,${(0.9 * dim).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(a, b, 2.4, 0, 7);
        ctx.fill();
      }
      if (d.lit > 0.01) {
        ctx.globalCompositeOperation = "lighter";
        halo(a, b, 14 + 14 * d.lit, "255,170,100", 0.6 * d.lit);
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = `rgba(255,232,208,${d.lit.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(a, b, 2.8, 0, 7);
        ctx.fill();
      }
      d.named = toward(d.named, d === focus ? 1 : 0, 0.0005);
      if (Math.abs(d.named - (d === focus ? 1 : 0)) > 0.01) coneMoving = true;
    });
    ctx.restore();

    // The nearest lit post is named. Its label is drawn outside the diamond's clip and kept on the
    // canvas, so a long title on a narrow screen is never cut.
    dots.forEach((d, n) => {
      if (d.named * show <= 0.01) return;
      const [a, b] = at[n];
      const title = titleOf(d.post);
      const meta = `${catName(d.c)} · ${d.post.date.replaceAll("-", ".")}`;
      const tf = `600 16px ${FONT}`;
      const mf = `12px ${FONT}`;
      ctx.save();
      ctx.globalAlpha = d.named * show;
      ctx.textBaseline = "middle";
      ctx.font = tf;
      let w = ctx.measureText(title).width;
      ctx.font = mf;
      w = Math.max(w, ctx.measureText(meta).width);
      // beside the dot, away from the apex; on the other side if that runs over the rim or over
      // another post; above the dot when neither side has room on the canvas
      const room = (s) => k * H2 - Math.abs(b - cy) - s * (a - cx);
      const over = (s) =>
        at.filter(
          ([x, y], j) => j !== n && Math.abs(y - b) < 24 && s * (x - a) > 0 && s * (x - a) < w + 30,
        ).length;
      let side = a >= apex.x ? 1 : -1;
      if (room(side) < w + 30 && room(-side) > room(side)) side = -side;
      else if (over(side) > over(-side) && room(-side) >= w + 30) side = -side;
      let left = side > 0 ? a + 20 : a - 20 - w;
      let y = b;
      if (left < 8 || left + w > W - 8) {
        left = Math.max(8, Math.min(W - 8 - w, a - w / 2));
        y = b - 36;
        side = 1;
      }
      ctx.textAlign = side > 0 ? "left" : "right";
      const x = side > 0 ? left : left + w;
      ctx.font = tf;
      ctx.fillStyle = "#f3ece2";
      ctx.fillText(title, x, y - 9);
      ctx.font = mf;
      ctx.fillStyle = "rgba(200,195,205,.75)";
      ctx.fillText(meta, x, y + 11);
      ctx.restore();
    });
  }

  // --- selection --------------------------------------------------------------
  function live() {
    const p = posts[cur];
    o.onLive(p ? `${catName(uni)} ${S.label}. ${titleOf(p)}, ${p.date}` : o.title);
  }

  function go(i) {
    if (i < 0 || i >= posts.length) return;
    const B = posts[i];
    goal = { t: B.t, x: B.x, ...VIEW };
    springing = false;
    const prevSmall = small;
    const prev = cur;
    cur = i;
    buildSmall();
    if (i !== prev && prev >= 0 && !reduce) {
      beams.push({ a: prev, b: i, born: clock });
      trip = {
        prevSmall: new Map(prevSmall.map((M) => [M.pi, M])),
        a: posts[prev],
        b: B,
        born: clock,
        from: { ...st },
        to: { ...goal },
        ai: prev,
      };
    }
    live();
    kick();
  }

  // Main sits in the middle with one universe beyond each edge. Inside a universe only the
  // opposite edge is open, and it leads back to Main.
  const layout = (c) => {
    if (c === HOME) return { F: HOME, ...OUT };
    const d = Object.keys(OUT).find((key) => OUT[key] === c);
    return { F: c, [OPP[d]]: HOME };
  };
  let face = layout(HOME);

  function enter(c, at = -1) {
    uni = c;
    posts = c === HOME ? [] : ALL[c].map((p, i) => ({ ...p, i }));
    cur = at >= 0 ? at : posts.length - 1;
    beams = [];
    trip = null;
    small = [];
    dropLabels();
    if (cur < 0) {
      st = { ...MAIN };
      goal = { ...st };
      return;
    }
    st = { t: posts[cur].t, x: posts[cur].x, ...VIEW };
    goal = { ...st };
    buildSmall();
  }

  // Switching universe: the view rushes toward the chosen edge until the old posts are crushed
  // onto infinity, then the next universe streams in from the opposite side and settles.
  const wdir = (d) => [-NRM[d][1], NRM[d][0]]; // screen edge normal -> (t,x) direction
  const reach = (q) => Math.tan(Math.min(q, 1) * H2 * 0.97);
  function warpStart(dir, q0 = 0, at = -1) {
    if (warp || face[dir] == null) return;
    beams = [];
    trip = null;
    springing = false;
    if (reduce) {
      face = layout(face[dir]);
      enter(face.F, at);
      live();
      kick();
      return;
    }
    warp = { dir, born: clock - Math.sqrt(q0) * 0.38, phase: 0, base: { ...goal }, at };
    kick();
  }
  function warpStep() {
    const w = warp;
    const [vt, vx] = wdir(w.dir);
    const e = clock - w.born;
    if (w.phase === 0) {
      const q = Math.min(1, e / 0.38);
      const L = reach(q * q) * w.base.s;
      st.t = w.base.t + vt * L;
      st.x = w.base.x + vx * L;
      if (q >= 1) {
        const old = { ...st };
        face = layout(face[w.dir]);
        enter(face.F, w.at);
        w.base = { ...goal };
        w.from = { eta: old.eta, s: old.s };
        const nt = w.base.t - vt * reach(1) * w.base.s;
        const nx = w.base.x - vx * reach(1) * w.base.s;
        gO.t += nt - old.t;
        gO.x += nx - old.x;
        w.phase = 1;
        w.born = clock;
        live();
      }
    }
    if (w.phase === 1) {
      const q = Math.min(1, (clock - w.born) / 0.6);
      const r = 1 - q;
      const L = reach(r * r * r) * w.base.s;
      st.t = w.base.t - vt * L;
      st.x = w.base.x - vx * L;
      const m = 1 - r * r * r;
      st.eta = w.from.eta + (w.base.eta - w.from.eta) * m;
      st.s = w.from.s + (w.base.s - w.from.s) * m;
      if (q >= 1) {
        st = { ...goal };
        warp = null;
      }
    }
  }

  // --- falling into an event --------------------------------------------------
  // The ring grows past the diamond to fill the screen, so it gets a canvas of its own over the
  // whole stage, which exists only while a dive lasts.
  let dv = null;
  function sizeDive() {
    if (!dv) return;
    dv.width = Math.round(SW * D);
    dv.height = Math.round(SH * D);
    dv.getContext("2d").setTransform(D, 0, 0, D, 0, 0);
  }
  function endDive() {
    if (!dv) return;
    dv.remove();
    dv.width = dv.height = 0;
    dv = null;
  }
  function drawDive() {
    if (!dive) return endDive();
    if (!dv) {
      dv = document.createElement("canvas");
      dv.setAttribute("aria-hidden", "true");
      dv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
      stage.append(dv);
      sizeDive();
    }
    const g = dv.getContext("2d");
    const e = Math.min(1, (clock - dive.born) / 0.8);
    let q = dive.dir > 0 ? e : 1 - e;
    q = q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2;
    // dive.x/y are on the diamond's canvas, which sits in the middle of the stage
    const x = (SW - W) / 2 + dive.x + (cx - dive.x) * q;
    const y = (SH - H) / 2 + dive.y + (cy - dive.y) * q;
    const R = 9 + q * Math.hypot(SW, SH) * 0.75;
    const lw = 1.6 + 5 * q;
    const al = 0.95 - 0.55 * q;
    g.clearRect(0, 0, SW, SH);
    g.fillStyle = "#050407";
    g.beginPath();
    g.arc(x, y, R, 0, 7);
    g.fill();
    // the ring's glow as a radial gradient with a Gaussian profile across the ring
    // (a shadowBlur this wide on a screen-sized arc is the slowest thing a canvas can do)
    const sg = 6 + 10 * q;
    const r0 = Math.max(0, R - 3 * sg);
    const r1 = R + 3 * sg;
    const peak = Math.min(0.9 * al, (0.9 * al * lw) / (sg * 2.5066));
    const gl = g.createRadialGradient(x, y, r0, x, y, r1);
    for (let j = -3; j <= 3; j += 0.5) {
      const r = R + j * sg;
      if (r < r0) continue;
      gl.addColorStop(
        (r - r0) / (r1 - r0),
        `rgba(255,154,77,${(peak * Math.exp((-j * j) / 2)).toFixed(4)})`,
      );
    }
    g.fillStyle = gl;
    g.beginPath();
    g.arc(x, y, r1, 0, 7);
    g.fill();
    g.strokeStyle = `rgba(255,190,130,${al.toFixed(3)})`;
    g.lineWidth = lw;
    g.beginPath();
    g.arc(x, y, R, 0, 7);
    g.stroke();
    if (e >= 1) {
      if (dive.dir > 0 && !dive.fired) {
        dive.fired = true;
        o.onOpen(posts[cur].slug);
      } else if (dive.dir < 0) {
        dive = null;
        endDive();
      }
    }
  }

  // ?perf: what a frame costs, where it can be read on the device itself
  const perf = { n: 0, draw: 0, gap: 0, worst: 0, at: 0, text: "" };
  function drawPerf(ms) {
    const now = performance.now();
    if (perf.at) {
      const gap = now - perf.at;
      perf.gap += gap;
      perf.worst = Math.max(perf.worst, gap);
    }
    perf.at = now;
    perf.draw += ms;
    if (++perf.n >= 30) {
      const fps = 1000 / (perf.gap / perf.n);
      perf.text = `${fps.toFixed(0)} fps · draw ${(perf.draw / perf.n).toFixed(1)} ms · worst ${perf.worst.toFixed(0)} ms · ${layerKey ? "still" : "moving"}`;
      perf.n = perf.draw = perf.gap = perf.worst = 0;
    }
    main.font = `11px ui-monospace, monospace`;
    main.textAlign = "left";
    main.fillStyle = "rgba(200,195,215,.8)";
    main.fillText(perf.text, 8, H - 10);
  }

  function openPost() {
    if (cur < 0 || dive) return;
    const [a, b] = px(...map(posts[cur].t, posts[cur].x));
    dive = reduce ? { x: cx, y: cy, born: clock - 1, dir: 1 } : { x: a, y: b, born: clock, dir: 1 };
    kick();
  }

  // --- animation loop -----------------------------------------------------------
  function kick() {
    if (!raf && alive) raf = requestAnimationFrame(step);
  }
  function step(now) {
    raf = 0;
    // nothing is moving: the twinkle and the grain are fine at half the frame rate
    if (layerKey !== null && settled() && !coneMoving && now - last < 30) return kick();
    // Real time, so a slow device drops frames instead of playing in slow motion. Only a long
    // gap (the tab was away, the loop was asleep) is treated as a single frame.
    let dt = (now - (last || now)) / 1000;
    if (dt > 0.25) dt = 1 / 60;
    last = now;
    clock += dt;
    const f = reduce ? 1 : 1 - Math.pow(0.0005, dt);
    if (warp) {
      warpStep();
      draw();
      kick();
      return;
    }
    if (trip && drag) trip = null;
    if (trip) {
      const q = tripP();
      const { a: A, b: B, from: F, to: G } = trip;
      st.t = A.t + (B.t - A.t) * q;
      st.x = A.x + (B.x - A.x) * q;
      st.eta = F.eta + (G.eta - F.eta) * q;
      st.s = F.s + (G.s - F.s) * q;
      vel.t = vel.x = 0;
      if (clock - trip.born > 1.4) {
        trip = null;
        st = { ...goal };
      }
      draw();
      kick();
      return;
    }
    const springy = !drag && !reduce && springing;
    for (const key of ["t", "x", "eta", "s"]) {
      let d = goal[key] - st[key];
      if (springy && (key === "t" || key === "x")) {
        // the spring is integrated in steps of at most 1/50 s, so a long frame cannot blow it up
        const n = Math.ceil(dt / 0.02) || 1;
        const h = dt / n;
        for (let i = 0; i < n; i++) {
          d = goal[key] - st[key];
          vel[key] = (vel[key] + d * 90 * h) * Math.pow(0.0003, h);
          st[key] += vel[key] * h;
        }
        d = goal[key] - st[key];
        if (Math.abs(d) < 1e-4 && Math.abs(vel[key]) < 1e-3) {
          st[key] = goal[key];
          vel[key] = 0;
        }
      } else {
        vel[key] = 0;
        st[key] = Math.abs(d) > 1e-4 ? st[key] + d * f : goal[key];
      }
    }
    if (
      springing &&
      Math.abs(goal.t - st.t) < 1e-4 &&
      Math.abs(goal.x - st.x) < 1e-4 &&
      !vel.t &&
      !vel.x
    )
      springing = false;
    draw();
    const moving = Object.keys(goal).some((key) => Math.abs(goal[key] - st[key]) > 1e-4);
    if (!reduce || moving || dive) kick();
  }

  // --- input --------------------------------------------------------------------
  // screen point -> offset (dt,dx) from the view origin, at the current boost and scale
  function unmap(ex, ey) {
    const r = cv.getBoundingClientRect();
    let X = (ex - r.left - cx) / k;
    let T = (cy - (ey - r.top)) / k;
    const m = Math.abs(X) + Math.abs(T);
    const lim = H2 * 0.94;
    if (m > lim) {
      X *= lim / m;
      T *= lim / m;
    }
    const u = Math.tan(T - X) * Math.exp(-st.eta);
    const v = Math.tan(T + X) * Math.exp(st.eta);
    return [((u + v) / 2) * st.s, ((v - u) / 2) * st.s];
  }
  // A mouse leaves the stage and the cone goes home; a finger's last touch stays where it was.
  function point(e) {
    const r = cv.getBoundingClientRect();
    ptr = { x: e.clientX - r.left, y: e.clientY - r.top, touch: e.pointerType === "touch" };
  }
  function onLeave() {
    if (ptr && !ptr.touch) ptr = null;
    kick();
  }
  function labelHit(e) {
    const r = cv.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    for (const d in labelAt) {
      const [a, b] = labelAt[d];
      if (Math.hypot(a - x, b - y) < 34) return d;
    }
    return null;
  }
  function hitAt(e) {
    const r = cv.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    let best = null;
    let bd = 22;
    for (const [a, b, i] of hits) {
      const d = Math.hypot(a - x, b - y);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  }

  // the inner part of the diamond pans; dragging the rim inward crosses that edge
  function onDown(e) {
    point(e);
    if (warp || dive) return;
    const r = cv.getBoundingClientRect();
    const X = (e.clientX - r.left - cx) / k;
    const T = (cy - (e.clientY - r.top)) / k;
    const rim = Math.abs(X) + Math.abs(T) > H2 * 0.62;
    const [dt, dx] = unmap(e.clientX, e.clientY);
    drag = {
      x: e.clientX,
      y: e.clientY,
      moved: false,
      rim,
      wt: st.t + dt,
      wx: st.x + dx,
      lt: performance.now(),
    };
    stage.setPointerCapture(e.pointerId);
  }
  function onMove(e) {
    point(e);
    if (!drag) {
      const h = labelHit(e);
      const over = h || hitAt(e) !== null || mainHit() !== null;
      stage.style.cursor = over ? "pointer" : "";
      if (h !== hoverDir) hoverDir = h;
      kick();
      return;
    }
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 6) drag.moved = true;
    if (!drag.moved) return;
    stage.style.cursor = "grabbing";
    if (drag.rim) {
      if (!drag.dir) {
        let best = null;
        let bv = 0;
        for (const d in NRM) {
          if (face[d] == null) continue;
          const v = -(dx * NRM[d][0] + dy * NRM[d][1]);
          if (v > bv) {
            bv = v;
            best = d;
          }
        }
        if (!best) return;
        drag.dir = best;
        drag.base = { ...goal };
      }
      const n = NRM[drag.dir];
      const pr = Math.max(0, -(dx * n[0] + dy * n[1]));
      const now = performance.now();
      drag.v = (pr - (drag.pr || 0)) / Math.max(1, now - drag.lt);
      drag.pr = pr;
      drag.lt = now;
      drag.q = Math.min(0.9, pr / (k * H2 * 1.1));
      const [vt, vx] = wdir(drag.dir);
      const L = reach(drag.q) * drag.base.s;
      st.t = drag.base.t + vt * L;
      st.x = drag.base.x + vx * L;
      kick();
      return;
    }
    const [dt2, dx2] = unmap(e.clientX, e.clientY);
    goal.t = st.t = drag.wt - dt2;
    goal.x = st.x = drag.wx - dx2;
    kick();
  }
  function onUp(e) {
    if (!drag) return;
    if (!drag.moved) {
      const edge = labelHit(e);
      const best = hitAt(e);
      const dot = mainHit();
      if (edge) warpStart(edge);
      else if (dot) warpStart(dot.dir, 0, dot.i);
      else if (best !== null) {
        if (best === cur) openPost();
        else go(best);
      }
    } else if (drag.dir) {
      if (drag.q > 0.35 || (drag.v || 0) > 0.5) warpStart(drag.dir, drag.q);
      else {
        springing = true;
        kick();
      }
    } else {
      // let go: spring back to the selected post (or Main's centre)
      goal.t = cur < 0 ? 0 : posts[cur].t;
      goal.x = cur < 0 ? 0 : posts[cur].x;
      springing = true;
      kick();
    }
    stage.style.cursor = "";
    drag = null;
  }
  function onKey(e) {
    const el = e.target;
    if (e.metaKey || e.ctrlKey || e.altKey || dive) return;
    if (
      el instanceof HTMLElement &&
      (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(el.tagName))
    )
      return;
    const homeDir = ["U", "L", "R", "D"].find((q) => face[q] === HOME);
    const keys = e.shiftKey
      ? { ArrowLeft: () => warpStart("D"), ArrowRight: () => warpStart("R") }
      : {
          ArrowUp: () => go(cur + 1),
          ArrowDown: () => go(cur - 1),
          ArrowLeft: () => warpStart("L"),
          ArrowRight: () => warpStart("U"),
          Escape: () => homeDir && warpStart(homeDir),
          Enter: () => openPost(),
          n: () => me === "owner" && o.onWrite(),
        };
    const fn = keys[e.key];
    if (fn) {
      e.preventDefault();
      fn();
    }
  }

  stage.addEventListener("pointerdown", onDown);
  stage.addEventListener("pointermove", onMove);
  stage.addEventListener("pointerup", onUp);
  stage.addEventListener("pointercancel", onUp);
  stage.addEventListener("pointerleave", onLeave);
  addEventListener("keydown", onKey);
  const ro = new ResizeObserver(resize);
  ro.observe(stage);

  // start: on Main, or (coming back from a post) inside that post's universe, climbing out of it
  const start = o.select ? ALL.findIndex((list) => list.some((p) => p.slug === o.select)) : -1;
  if (start > 0) {
    face = layout(start);
    enter(
      start,
      ALL[start].findIndex((p) => p.slug === o.select),
    );
    dive = { x: 0, y: 0, born: reduce ? clock - 1 : clock, dir: -1, follow: true };
  } else enter(HOME);
  live();
  resize();
  if (dive && dive.follow) {
    const [a, b] = px(...map(posts[cur].t, posts[cur].x));
    dive.x = a;
    dive.y = b;
  }
  document.fonts?.ready.then(() => {
    if (!alive) return;
    dropLabels();
    buildSmall();
    kick();
  });
  kick();

  return {
    setLang(l) {
      lang = l;
      S = o.strings(l);
      dropLabels();
      buildSmall();
      live();
      kick();
    },
    setMe(m) {
      me = m;
    },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      endDive();
      dropLabels();
      layer.width = layer.height = 0;
      ro.disconnect();
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerup", onUp);
      stage.removeEventListener("pointercancel", onUp);
      stage.removeEventListener("pointerleave", onLeave);
      removeEventListener("keydown", onKey);
    },
  };
}
