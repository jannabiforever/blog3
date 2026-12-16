/* eslint-disable-next-line @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- WebGL drawing code, kept untyped like the other engines.
//
// The black hole of the Hawking view: one fragment shader on a full-screen triangle. Each pixel's
// light ray is followed backwards through the space round a spinning (Kerr) hole, picking up the
// accretion disk wherever it crosses the disk's plane and ending either in the hole or on the
// sky. Lengths are in Schwarzschild radii of a still hole of the same mass (M = 1/2). The path is
// the exact one: Hamilton's equations for light in Kerr-Schild coordinates, which stay regular
// across the horizon. With no spin it is the Schwarzschild picture.
//
// Steps grow with distance from the hole, so most of the screen (rays that pass far from it)
// costs a handful of steps, and only the pixels near the shadow pay for the tight orbits.

import { frame, horizon, isco } from "./kerr";

/**
 * Impact parameter of a still hole's photon sphere: its shadow's radius seen from far away. The
 * screen is laid out by it whatever the spin, which only flattens and shifts the shadow within.
 */
export const B_CRIT = 2.598;
/** Where the camera rests, in Schwarzschild radii. */
export const REST = 50;

const VERT = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;

uniform vec2 uRes;      // render px
uniform float uPx;      // render px per CSS px
uniform vec2 uCenter;   // the hole on screen, CSS px from the top left
uniform float uFocal;   // CSS px
uniform float uDist;    // camera distance
uniform float uElev;    // camera height above the disk's plane, radians
uniform float uTime;
uniform float uShadow;  // the shadow's radius on screen right now, CSS px
uniform float uWin;     // radius of the opening the next universe is seen through, CSS px
uniform float uGain;
uniform float uWarp;    // 0 at rest, 1 while falling through
uniform float uSpin;    // the spin as a length (-0.5 .. 0.5), of the hole run backwards in time
uniform float uHorizon; // where a ray counts as lost
uniform float uInner;   // the disk's inner edge
uniform vec4 uT;        // the camera's frame, lowered: time leg, then forward, right, up (t, x, y, z)
uniform vec4 uF;
uniform vec4 uR;
uniform vec4 uU;
uniform float uSeed;
uniform float uOuter;   // the disk's outer edge
uniform vec3 uLo;
uniform vec3 uMid;
uniform vec3 uHi;

const int STEPS = 120;
const float TAU = 6.2831853;

float hash21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

// value noise that repeats every \`per\` cells along x, so it closes around the disk
float ringNoise(vec2 p, float per) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float x0 = mod(i.x, per);
  float x1 = mod(i.x + 1.0, per);
  return mix(
    mix(hash21(vec2(x0, i.y)), hash21(vec2(x1, i.y)), f.x),
    mix(hash21(vec2(x0, i.y + 1.0)), hash21(vec2(x1, i.y + 1.0)), f.x),
    f.y
  );
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x),
        mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x),
        mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y),
    f.z
  );
}

// gas streaks at radius r, angle a (in turns)
float streaks(float r, float a) {
  return ringNoise(vec2(a * 14.0, r * 2.1), 14.0) * 0.5
       + ringNoise(vec2(a * 37.0, r * 4.7 + 9.0), 37.0) * 0.32
       + ringNoise(vec2(a * 6.0, r * 9.5 + 3.0), 6.0) * 0.18;
}

// one layer of stars: each cell of a grid in direction space holds one
vec3 starLayer(vec3 d, float scale, float size, float keep) {
  vec3 q = d * scale + uSeed;
  vec3 c = floor(q);
  if (hash31(c + 7.1) > keep) return vec3(0.0);
  vec3 s = c + 0.15 + 0.7 * hash33(c);
  vec3 e = q - s;
  float b = exp(-dot(e, e) / (size * size));
  float m = hash31(c + 3.3);
  vec3 tint = mix(vec3(1.0, 0.86, 0.72), vec3(0.74, 0.84, 1.0), hash31(c + 1.7));
  return tint * b * (0.22 + 1.5 * m * m * m * m);
}

// far is how much of the ray's turn round the hole is left out: 1 for a ray barely bent, 0 for
// one bent right round, whose stars are squeezed too small to draw one by one
vec3 sky(vec3 d, float far) {
  // a pixel's width in direction space, so a star stays about a pixel wide at any zoom
  float px = 1.0 / uFocal;
  // close to the hole the sky is squeezed so hard across the shadow's edge that a star a pixel
  // wide would thin out to nothing: there they are drawn larger, and come out as long arcs
  float big = 1.0 + 1.1 * uWarp;
  vec3 c = starLayer(d, 46.0, max(0.03, 46.0 * px * 1.15) * big, 0.7) * 1.25;
  c += starLayer(d, 97.0, max(0.05, 97.0 * px * 0.95) * big, 0.4) * 0.75;
  float n = noise3(d * 2.1 + uSeed) * 0.62 + noise3(d * 5.3 - uSeed) * 0.38;
  n = smoothstep(0.45, 0.95, n);
  vec3 cloud = mix(uLo, uMid, 0.35) * n * n * 0.05;
  if (uWarp > 0.002) {
    // light falling towards the hole gains energy: fainter stars and the clouds between them
    // come up, which is what shows the stretching
    c += starLayer(d.zxy, 33.0, 0.05 * big, 1.0) * 1.1 * uWarp;
    c += starLayer(d.yzx, 67.0, 0.075 * big, 1.0) * 0.8 * uWarp;
    float f = noise3(d * 8.7 + uSeed) * 0.6 + noise3(d * 19.0 - uSeed) * 0.4;
    cloud = cloud * (1.0 + 4.0 * uWarp) + mix(uMid, uHi, 0.35) * f * f * f * (0.25 + n) * 0.3 * uWarp;
    c *= 1.0 + 1.2 * uWarp;
  }
  // in place of the stars too small to draw, their light evened out
  c = c * far + vec3(0.9, 0.92, 1.0) * (1.0 - far) * (0.012 + 0.05 * uWarp);
  return c + cloud;
}

// the radius r of a point in Kerr-Schild coordinates (spin axis y): surfaces of constant r are
// flattened ellipsoids, and r = 0 is a ring of radius a in the disk's plane
float ksR(vec3 q) {
  float w = dot(q, q) - uSpin * uSpin;
  return sqrt(0.5 * (w + sqrt(w * w + 4.0 * uSpin * uSpin * q.y * q.y)));
}

// Light in the Kerr metric g = eta + f l l (Kerr-Schild form, M = 1/2), from the Hamiltonian
// H = (p.p - E^2)/2 - f (E + l.p)^2 / 2: the velocity dx = dH/dp and the force dp = -dH/dx.
void kick(vec3 x, vec3 p, float E, out vec3 vel, out vec3 force) {
  float a2 = uSpin * uSpin;
  float rho2 = dot(x, x);
  float w = rho2 - a2;
  float r2 = 0.5 * (w + sqrt(w * w + 4.0 * a2 * x.y * x.y));
  float r = sqrt(r2);
  float Ai = 1.0 / (r2 + a2);
  vec3 l = vec3((r * x.x + uSpin * x.z) * Ai, x.y / r, (r * x.z - uSpin * x.x) * Ai);
  float D = r2 * r2 + a2 * x.y * x.y;
  float f = r2 * r / D;
  float Phi = E + dot(l, p);
  // gradients of r, f and l.p (p held fixed)
  vec3 dr = (r * x + vec3(0.0, a2 * x.y / r, 0.0)) / (2.0 * r2 - rho2 + a2);
  vec3 df = (3.0 * r2 * dr - r2 * r * (4.0 * r2 * r * dr + vec3(0.0, 2.0 * a2 * x.y, 0.0)) / D) / D;
  float xp = x.x * p.x + x.z * p.z;
  float N = r * xp + uSpin * (x.z * p.x - x.x * p.z);
  vec3 dN = dr * xp + r * vec3(p.x, 0.0, p.z) + uSpin * vec3(-p.z, 0.0, p.x);
  vec3 dS = dN * Ai - N * 2.0 * r * dr * Ai * Ai + vec3(0.0, p.y / r, 0.0) - x.y * p.y * dr / r2;
  vel = p - f * Phi * l;
  force = 0.5 * Phi * Phi * df + f * Phi * dS;
}

// the disk's light where a ray crosses its plane: rgb already weighted by alpha.
// p, E: the light's momentum and energy there; E0: its energy as the camera took it
vec4 disk(vec3 hit, vec3 p, float E, float E0) {
  float rc = length(hit.xz);
  float r = sqrt(max(rc * rc - uSpin * uSpin, 1.0e-4));
  if (r < uInner || r > uOuter) return vec4(0.0);
  float a = atan(hit.z, hit.x);
  // gas on a circular orbit going the hole's way round: its angular velocity and the time
  // component of its four-velocity, then the light's shift between it and the camera
  float sm = 0.70710678; // sqrt(M), M = 1/2
  float r32 = r * sqrt(r);
  float au = -uSpin; // the hole's own spin: uSpin is the reversed one
  float om = -sm / (r32 + au * sm); // and in the reversed hole the gas runs backwards too
  float ut = (r32 + au * sm) / (pow(r, 0.75) * sqrt(max(r32 - 1.5 * sqrt(r) + 2.0 * au * sm, 1.0e-3)));
  float g = E / (E0 * ut * max(E - om * (hit.x * p.z - hit.z * p.x), 1.0e-3));
  g = min(g, 3.0);

  // the gas turns faster further in; two copies of the pattern, half a period apart, are
  // crossfaded so the shear never winds the streaks up for good
  float w = 2.6 * pow(r, -1.5);
  float turn = a / TAU;
  float f0 = fract(uTime / 40.0);
  float f1 = fract(uTime / 40.0 + 0.5);
  float n = mix(
    streaks(r, turn - w * (f0 - 0.5) * 40.0 / TAU + 0.37),
    streaks(r, turn - w * (f1 - 0.5) * 40.0 / TAU),
    abs(2.0 * f0 - 1.0)
  );

  float fade = 1.0 - smoothstep(uOuter * 0.35, uOuter, r);
  float edge = smoothstep(uInner, uInner + 0.35, r) * fade * fade;
  float dens = edge * (0.12 + 1.3 * n * n);
  // inside 2.6 the gas keeps heating, but more slowly, or the inner edge would burn out to white
  float T = pow(2.6 / r, r < 2.6 ? 0.35 : 0.75) * g * 1.75;
  // past what a still hole's disk ever reaches, the brightness climbs more gently
  T = T < 2.0 ? T : 2.0 + (T - 2.0) * 0.3;
  vec3 c = mix(uLo, uMid, smoothstep(0.12, 0.7, T));
  c = mix(c, uHi, smoothstep(0.7, 1.5, T));
  float alpha = clamp(dens * 1.3, 0.0, 0.96);
  return vec4(c * (0.12 + 2.4 * T * T * T) * dens, alpha);
}

void main() {
  vec2 css = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  vec2 uv = vec2(css.x - uCenter.x, uCenter.y - css.y);
  float rho = length(uv);

  // Falling through, the next universe is first seen through a round opening ahead: its whole
  // sky is squeezed towards the rim, which shines.
  float open = 1.0;
  vec3 rim = vec3(0.0);
  if (uWin < 1.0e5) {
    float s = rho / max(uWin, 0.001);
    float band = (rho - uWin) / (3.0 + uWin * 0.035);
    rim = uHi * exp(-band * band) * 0.9 + uMid * exp(-abs(rho - uWin) / (10.0 + uWin * 0.12)) * 0.35;
    if (s >= 1.0) {
      gl_FragColor = vec4((vec3(0.0196, 0.0157, 0.0275) * 0.0 + rim) * uGain, 1.0);
      return;
    }
    float s2 = s * s;
    uv /= 1.0 - 0.93 * s2 * s2;
    open = 1.0 - s2 * s2 * s2 * s2 * 0.5;
  }
  uv /= uFocal;

  float ce = cos(uElev), se = sin(uElev);
  vec3 ro = uDist * vec3(0.0, se, -ce);
  // The camera hovers where it is. Following the light that reaches it backwards is the same
  // as sending light out from it in the hole run backwards in time, which is the same hole
  // spinning the other way (uSpin is already that one's). Sent that way the ray falls through
  // the horizon like anything else, where the backward one would pile up on it for ever.
  vec3 d = normalize(vec3(1.0, uv.x, uv.y));
  vec4 p4 = uT + d.x * uF + d.y * uR + d.z * uU;
  float E = -p4.x;
  float E0 = E;
  vec3 p = p4.yzw;
  vec3 x = ro;
  float esc = max(34.0, uOuter + 6.0);
  vec3 col = vec3(0.0);
  float A = 0.0;
  bool out_ = false;
  int seen = 0;
  vec3 v = vec3(0.0);
  vec3 v0 = vec3(0.0);
  float turn = 0.0;

  for (int i = 0; i < STEPS; i++) {
    float re = length(x);
    float r = ksR(x);
    if (r < uHorizon) break;
    if (re > esc && dot(x, v) > 0.0 && i > 0) { out_ = true; break; }
    // right by the hole the paths curl tightest, and there the steps are halved again
    float dt = re * mix(0.14, 0.6, smoothstep(1.4, 16.0, re)) * mix(0.5, 1.0, smoothstep(0.9, 1.7, re));
    // midpoint rule
    vec3 v1, f1, v2, f2;
    kick(x, p, E, v1, f1);
    kick(x + v1 * (0.5 * dt), p + f1 * (0.5 * dt), E, v2, f2);
    p += f2 * dt;
    vec3 q = x + v2 * dt;
    // only the path matters, so the momentum is rescaled to keep the pace near one
    float sc = 1.0 / length(v2);
    vec3 vn = v2 * sc;
    p *= sc; E *= sc;
    if (i == 0) v0 = vn; else turn += length(vn - v);
    v = vn;
    // the first two crossings are the disk itself and its lensed far side; later ones pile up
    // into the photon ring, thinner than a pixel, which is drawn smooth below instead
    if (x.y * q.y < 0.0 && seen < 2) {
      seen++;
      vec4 dk = disk(mix(x, q, x.y / (x.y - q.y)), p, E, E0);
      col += (1.0 - A) * dk.rgb;
      A += (1.0 - A) * dk.a;
    }
    x = q;
  }
  // light that circled the hole before leaving: a thin ring at the shadow's edge. How far a
  // ray is from that edge is read off how far round it was bent.
  float wide = max(0.012, 0.75 * uDist / (uFocal * uPx));
  float off = 1.741 * exp(-turn);
  float ring = out_ ? exp(-off * off / (wide * wide)) : 0.0;
  col += (1.0 - A) * mix(uMid, uHi, 0.55) * ring * (0.55 - 0.3 * uv.x / (length(uv) + 1.0e-5));
  if (out_) {
    vec3 to = v;
    col += (1.0 - A) * (vec3(0.0196, 0.0157, 0.0275) + sky(to, smoothstep(0.0, 0.75, dot(v0, to))));
  }

  // the disk's glare around the hole
  float halo = exp(-rho / (uShadow * 2.4 + 1.0));
  col += mix(uLo, uMid, 0.6) * halo * (out_ ? 0.16 : 0.035);

  col = col * open + rim;
  // bright gas keeps its colour: the curve is applied to the brightest channel, and only the
  // very hottest part washes out to white
  float L = max(col.r, max(col.g, col.b));
  float M = 1.0 - exp(-L * 1.15);
  col = mix(col * (M / max(L, 1.0e-4)), vec3(M), smoothstep(1.2, 5.0, L) * 0.7);
  col *= uGain;
  col += (hash21(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 160.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error(log || "shader failed to compile");
  }
  return s;
}

/**
 * @param {HTMLCanvasElement} canvas
 * @returns {null | { lost: boolean, resize(w: number, h: number, px: number): void, draw(s: object): void, destroy(): void }}
 *   null when WebGL (with high precision floats) is not there
 */
export function createHole(canvas) {
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl) return null;
  const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  if (!hp || hp.precision < 23) return null;

  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (e) {
    console.warn("hawking: no shader", e);
    return null;
  }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const U = {};
  for (const n of [
    "uRes",
    "uPx",
    "uCenter",
    "uFocal",
    "uDist",
    "uElev",
    "uTime",
    "uShadow",
    "uWin",
    "uGain",
    "uWarp",
    "uSpin",
    "uHorizon",
    "uInner",
    "uT",
    "uF",
    "uR",
    "uU",
    "uSeed",
    "uOuter",
    "uLo",
    "uMid",
    "uHi",
  ])
    U[n] = gl.getUniformLocation(prog, n);

  let px = 1;
  let lost = false;
  const onLost = (e) => {
    e.preventDefault();
    lost = true;
  };
  canvas.addEventListener("webglcontextlost", onLost);

  return {
    /** the context is gone: nothing is drawn until the page is loaded again */
    get lost() {
      return lost;
    },
    /** size in CSS px, and how many render px each of them gets */
    resize(w, h, ratio) {
      px = ratio;
      const cw = Math.max(1, Math.round(w * ratio));
      const ch = Math.max(1, Math.round(h * ratio));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      gl.viewport(0, 0, cw, ch);
    },
    /**
     * @param {object} s
     * @param {number} s.cx @param {number} s.cy the hole on screen, CSS px
     * @param {number} s.shadow the shadow's radius at rest, CSS px
     * @param {number} s.dist camera distance (REST at rest)
     * @param {number} s.zoom
     * @param {number} s.win opening radius in CSS px, Infinity when there is none
     * @param {number} s.gain
     * @param {number} [s.warp] 0 at rest, 1 while falling through: more of the sky lights up, and
     *   is seen drawn out into arcs round the hole
     * @param {number} s.time seconds
     * @param {{ lo: number[], mid: number[], hi: number[], seed: number, elev: number, roll: number, outer: number, spin?: number }} s.look
     *   spin: the hole's, as a fraction of the most it can have (0 .. 1); the gas goes its way round
     */
    draw(s) {
      if (lost) return;
      const focal = (s.shadow / Math.tan(Math.asin(B_CRIT / REST))) * s.zoom;
      const sin = Math.min(0.999, B_CRIT / s.dist);
      gl.uniform2f(U.uRes, canvas.width, canvas.height);
      gl.uniform1f(U.uPx, px);
      gl.uniform2f(U.uCenter, s.cx, s.cy);
      gl.uniform1f(U.uFocal, focal);
      gl.uniform1f(U.uDist, s.dist);
      gl.uniform1f(U.uElev, s.look.elev);
      gl.uniform1f(U.uTime, s.time % 4000);
      gl.uniform1f(U.uShadow, Math.min(4000, focal * Math.tan(Math.asin(sin))));
      gl.uniform1f(U.uWin, Number.isFinite(s.win) ? s.win : 1e6);
      gl.uniform1f(U.uGain, s.gain);
      gl.uniform1f(U.uWarp, s.warp ?? 0);
      // the shader follows its rays in the hole run backwards in time, which spins the other way
      const spin = s.look.spin ?? 0;
      const a = -0.5 * spin;
      gl.uniform1f(U.uSpin, a);
      gl.uniform1f(U.uHorizon, horizon(spin));
      gl.uniform1f(U.uInner, isco(spin));
      const fr = frame(s.dist, s.look.elev, s.look.roll, a);
      gl.uniform4fv(U.uT, fr[0]);
      gl.uniform4fv(U.uF, fr[1]);
      gl.uniform4fv(U.uR, fr[2]);
      gl.uniform4fv(U.uU, fr[3]);
      gl.uniform1f(U.uSeed, s.look.seed);
      gl.uniform1f(U.uOuter, s.look.outer);
      gl.uniform3fv(U.uLo, s.look.lo);
      gl.uniform3fv(U.uMid, s.look.mid);
      gl.uniform3fv(U.uHi, s.look.hi);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy() {
      canvas.removeEventListener("webglcontextlost", onLost);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      canvas.width = canvas.height = 0;
    },
  };
}
