/* eslint-disable-next-line @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- WebGL drawing code, kept untyped like the other engines.
//
// The black hole of the Hawking view: one fragment shader on a full-screen triangle. Each pixel's
// light ray is followed backwards through Schwarzschild space (lengths in Schwarzschild radii),
// picking up the accretion disk wherever it crosses the disk's plane and ending either in the
// hole or on the sky. The bending is the exact one for a non-rotating hole: in flat coordinates a
// photon with angular momentum h obeys x'' = -(3/2) h² x / r⁵.
//
// Steps grow with distance from the hole, so most of the screen (rays that pass far from it)
// costs a handful of steps, and only the pixels near the shadow pay for the tight orbits.

/** Impact parameter of the photon sphere: the shadow's radius seen from far away. */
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
uniform float uRoll;
uniform float uTime;
uniform float uShadow;  // the shadow's radius on screen right now, CSS px
uniform float uWin;     // radius of the opening the next universe is seen through, CSS px
uniform float uGain;
uniform float uWarp;    // 0 at rest, 1 while falling through
uniform float uSeed;
uniform float uOuter;   // the disk's outer edge
uniform vec3 uLo;
uniform vec3 uMid;
uniform vec3 uHi;

const int STEPS = 120;
const float INNER = 2.6;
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

// the disk's light where a ray crosses its plane: rgb already weighted by alpha
vec4 disk(vec3 hit, vec3 v) {
  float r = length(hit.xz);
  if (r < INNER || r > uOuter) return vec4(0.0);
  float a = atan(hit.z, hit.x);
  // orbital speed as a static observer there measures it, and the light's shift from it
  float beta = min(0.92, sqrt(0.5 / (r - 1.0)));
  vec3 u = vec3(-sin(a), 0.0, cos(a));
  float g = sqrt(1.0 - beta * beta) / (1.0 + beta * dot(u, normalize(v)));
  g *= sqrt(1.0 - 1.0 / r);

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
  float edge = smoothstep(INNER, INNER + 0.35, r) * fade * fade;
  float dens = edge * (0.12 + 1.3 * n * n);
  float T = pow(INNER / r, 0.75) * g * 1.75;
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
  vec3 fw = vec3(0.0, -se, ce);
  vec3 rt = vec3(1.0, 0.0, 0.0);
  vec3 up = vec3(0.0, ce, se);
  float cr = cos(uRoll), sr = sin(uRoll);
  vec3 rd = normalize(fw + uv.x * (cr * rt + sr * up) + uv.y * (cr * up - sr * rt));
  // The camera hovers at its radius, where lengths along the radius are longer by
  // 1 / sqrt(1 - 1/r) than the coordinates say. Far away that is nothing; close in it squeezes
  // the whole sky outside into a narrowing cone, stretched round the shadow's edge.
  rd = normalize(rd + fw * dot(rd, fw) * (sqrt(max(0.0, 1.0 - 1.0 / uDist)) - 1.0));

  vec3 p = ro;
  vec3 v = rd;
  vec3 hv = cross(p, v);
  float h2 = dot(hv, hv);
  float esc = max(34.0, uOuter + 6.0);
  vec3 col = vec3(0.0);
  float A = 0.0;
  bool out_ = false;
  int seen = 0;

  for (int i = 0; i < STEPS; i++) {
    float r2 = dot(p, p);
    float r = sqrt(r2);
    if (r < 1.03) break;
    if (r > esc && dot(p, v) > 0.0) { out_ = true; break; }
    float dt = r * mix(0.05, 0.3, smoothstep(1.4, 16.0, r));
    v -= 1.5 * h2 * p / (r2 * r2 * r) * dt;
    vec3 q = p + v * dt;
    // the first two crossings are the disk itself and its lensed far side; later ones pile up
    // into the photon ring, thinner than a pixel, which is drawn smooth below instead
    if (p.y * q.y < 0.0 && seen < 2) {
      seen++;
      vec4 d = disk(mix(p, q, p.y / (p.y - q.y)), v);
      col += (1.0 - A) * d.rgb;
      A += (1.0 - A) * d.a;
    }
    p = q;
  }
  // light that circled the hole before leaving: a thin ring at the shadow's edge
  float b = sqrt(h2);
  float wide = max(0.012, 0.75 * uDist / (uFocal * uPx));
  float ring = exp(-(b - 2.6) * (b - 2.6) / (wide * wide));
  col += (1.0 - A) * mix(uMid, uHi, 0.55) * ring * (0.55 - 0.3 * uv.x / (length(uv) + 1.0e-5));
  if (out_) {
    vec3 to = normalize(v);
    col += (1.0 - A) * (vec3(0.0196, 0.0157, 0.0275) + sky(to, smoothstep(0.0, 0.75, dot(rd, to))));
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
    "uRoll",
    "uTime",
    "uShadow",
    "uWin",
    "uGain",
    "uWarp",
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
     * @param {{ lo: number[], mid: number[], hi: number[], seed: number, elev: number, roll: number, outer: number }} s.look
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
      gl.uniform1f(U.uRoll, s.look.roll);
      gl.uniform1f(U.uTime, s.time % 4000);
      gl.uniform1f(U.uShadow, Math.min(4000, focal * Math.tan(Math.asin(sin))));
      gl.uniform1f(U.uWin, Number.isFinite(s.win) ? s.win : 1e6);
      gl.uniform1f(U.uGain, s.gain);
      gl.uniform1f(U.uWarp, s.warp ?? 0);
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
