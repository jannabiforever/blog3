import katex from "katex";

// What the Feynman view shows when a vertex is clicked: the interaction term behind each kind
// of vertex, what to call it and a line about it, and the particles' names. All typeset here
// with KaTeX so the client gets finished HTML and never loads it. In the lines, $...$ is math.

const TERMS = {
  qqg: String.raw`g_s\,\bar q\,\gamma^\mu T^a q\,G^a_\mu`,
  ggg: String.raw`-g_s\,f^{abc}\,(\partial_\mu G^a_\nu)\,G^{b\,\mu}G^{c\,\nu}`,
  gggg: String.raw`-\tfrac14\,g_s^2\,f^{eab}f^{ecd}\,G^a_\mu G^b_\nu G^{c\,\mu}G^{d\,\nu}`,
  ffa: String.raw`e\,Q_f\,\bar f\gamma^\mu f\,A_\mu`,
  ffZ: String.raw`\frac{g}{2\cos\theta_W}\,\bar f\gamma^\mu\,(g_V^f - g_A^f\gamma^5)\,f\,Z_\mu`,
  lnW: String.raw`\frac{g}{\sqrt2}\,\bar\nu_{\ell L}\gamma^\mu\,\ell_L\,W^+_\mu + \text{h.c.}`,
  qqW: String.raw`\frac{g}{\sqrt2}\,V_{ij}\,\bar u_{iL}\gamma^\mu d_{jL}\,W^+_\mu + \text{h.c.}`,
  ffH: String.raw`-\frac{m_f}{v}\,\bar f f\,H`,
  WWa: String.raw`\begin{aligned} ie\,\big(\,& W^+_{\mu\nu}W^{-\mu}A^\nu - W^-_{\mu\nu}W^{+\mu}A^\nu \\
    &+ F_{\mu\nu}W^{+\mu}W^{-\nu}\,\big) \end{aligned}`,
  WWZ: String.raw`\begin{aligned} ig\cos\theta_W\,\big(\,& W^+_{\mu\nu}W^{-\mu}Z^\nu
    - W^-_{\mu\nu}W^{+\mu}Z^\nu \\ &+ Z_{\mu\nu}W^{+\mu}W^{-\nu}\,\big) \end{aligned}`,
  WWaa: String.raw`\begin{aligned} -e^2\,\big(\,& W^+_\mu W^{-\mu}A_\nu A^\nu \\
    &- W^+_\mu A^\mu\,W^-_\nu A^\nu\,\big) \end{aligned}`,
  WWH: String.raw`g\,m_W\,W^+_\mu W^{-\mu}\,H`,
  ZZH: String.raw`\frac{g\,m_Z}{2\cos\theta_W}\,Z_\mu Z^\mu\,H`,
  HHH: String.raw`-\frac{m_H^2}{2v}\,H^3`,
} as const;

// every particle a line can be, by the key the engine uses ("~" marks an antifermion)
const FERMIONS: Record<string, [string, string]> = {
  u: ["u", String.raw`\bar u`],
  c: ["c", String.raw`\bar c`],
  t: ["t", String.raw`\bar t`],
  d: ["d", String.raw`\bar d`],
  s: ["s", String.raw`\bar s`],
  b: ["b", String.raw`\bar b`],
  e: ["e^-", "e^+"],
  mu: [String.raw`\mu^-`, String.raw`\mu^+`],
  tau: [String.raw`\tau^-`, String.raw`\tau^+`],
  nue: [String.raw`\nu_e`, String.raw`\bar\nu_e`],
  numu: [String.raw`\nu_\mu`, String.raw`\bar\nu_\mu`],
  nutau: [String.raw`\nu_\tau`, String.raw`\bar\nu_\tau`],
};
const PARTICLES: Record<string, string> = {
  g: "g",
  a: String.raw`\gamma`,
  "W+": "W^+",
  "W-": "W^-",
  Z: "Z",
  H: "H",
  ...Object.fromEntries(
    Object.entries(FERMIONS).flatMap(([k, [p, anti]]) => [
      [k, p],
      [`~${k}`, anti],
    ]),
  ),
};

export type VertexType = keyof typeof TERMS;

// name: the usual English name, shown in both languages. say: [ko, en]; the Korean keeps the
// field's own English terms (flavor, coupling, non-abelian) where a translation would read oddly.
const ABOUT: Record<VertexType, { name: string; say: [string, string] }> = {
  qqg: {
    name: "Strong · quark–gluon",
    say: [
      "쿼크가 글루온을 방출하거나 흡수하고, 글루온은 쿼크–반쿼크 쌍이 된다. 쿼크의 color에는 $SU(3)$ generator $T^a$가 작용한다.",
      "A quark emits or absorbs a gluon, or a gluon turns into a pair; colour turns by $T^a$.",
    ],
  },
  ggg: {
    name: "Strong · three-gluon",
    say: [
      "글루온끼리 직접 결합한다. $SU(3)$가 non-abelian이라 $-\\tfrac14 G^a_{\\mu\\nu}G^{a\\,\\mu\\nu}$에서 나오는 cubic term.",
      "Gluons couple to gluons directly: the non-abelian part of $-\\tfrac14 G^a_{\\mu\\nu}G^{a\\,\\mu\\nu}$.",
    ],
  },
  gggg: {
    name: "Strong · four-gluon",
    say: [
      "$-\\tfrac14 G^a_{\\mu\\nu}G^{a\\,\\mu\\nu}$의 $g_s^2$ 차수 quartic term. 글루온 넷이 한 점에서 만난다.",
      "The $g_s^2$ piece of $-\\tfrac14 G^a_{\\mu\\nu}G^{a\\,\\mu\\nu}$: four gluons meet at one point.",
    ],
  },
  ffa: {
    name: "Electromagnetic",
    say: [
      "전하 $Q_f$인 페르미온이 광자와 결합한다. flavor는 바뀌지 않는다.",
      "A fermion of charge $Q_f$ couples to the photon. Flavour stays.",
    ],
  },
  ffZ: {
    name: "Weak · neutral current",
    say: [
      "$Z$는 flavor를 바꾸지 않고 결합하며, 중성미자와도 결합한다.",
      "The $Z$ couples without changing flavour, to neutrinos too.",
    ],
  },
  lnW: {
    name: "Weak · charged current (leptons)",
    say: [
      "$W$가 charged lepton $\\ell$과 그 중성미자 $\\nu_\\ell$을 잇는다. left-handed 성분만 결합한다.",
      "The $W$ joins a charged lepton $\\ell$ to its neutrino $\\nu_\\ell$. Only left-handed parts take part.",
    ],
  },
  qqW: {
    name: "Weak · charged current (quarks)",
    say: [
      "$W$가 up-type 쿼크 $u_i$와 down-type 쿼크 $d_j$를 잇는다. generation mixing은 CKM matrix $V_{ij}$가 정한다.",
      "The $W$ joins an up-type quark $u_i$ to a down-type $d_j$; the CKM matrix $V_{ij}$ sets the mixing.",
    ],
  },
  ffH: {
    name: "Yukawa coupling",
    say: [
      "힉스와 페르미온의 coupling은 질량 $m_f$에 비례한다.",
      "The Higgs couples to a fermion in proportion to its mass $m_f$.",
    ],
  },
  WWa: {
    name: "Triple gauge coupling · WWγ",
    say: [
      "$W$는 전하를 띠므로 광자와 결합한다.",
      "The $W$ is charged, so it couples to the photon.",
    ],
  },
  WWZ: {
    name: "Triple gauge coupling · WWZ",
    say: [
      "$SU(2)_L$이 non-abelian이라 gauge boson끼리 결합한다.",
      "Gauge bosons coupling to each other, because $SU(2)_L$ is non-abelian.",
    ],
  },
  WWaa: {
    name: "Quartic gauge coupling · WWγγ",
    say: [
      "$W$ 둘과 광자 둘이 한 점에서 만난다. $SU(2)_L$이 non-abelian이라 생기는 quartic term.",
      "Two $W$s and two photons meet at one point: a quartic term, there because $SU(2)_L$ is non-abelian.",
    ],
  },
  WWH: {
    name: "Higgs–W coupling",
    say: [
      "$W$에 질량을 주는 바로 그 항에서 나온다.",
      "From the very term that gives the $W$ its mass.",
    ],
  },
  ZZH: {
    name: "Higgs–Z coupling",
    say: ["$Z$에 질량을 주는 항에서 나온다.", "From the term that gives the $Z$ its mass."],
  },
  HHH: {
    name: "Higgs self-coupling",
    say: [
      "힉스 potential을 vacuum expectation value $v$ 근처에서 전개하면 나온다.",
      "From expanding the Higgs potential about the vacuum value $v$.",
    ],
  },
};

const inline = (tex: string) => katex.renderToString(tex, { output: "html", throwOnError: true });
const escape = (t: string) =>
  t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c] ?? c);
/** a line of prose with $math$ in it, as HTML */
const prose = (t: string) =>
  t
    .split("$")
    // a formula stays on one line
    .map((part, i) =>
      i % 2 ? `<span style="white-space:nowrap">${inline(part)}</span>` : escape(part),
    )
    .join("");

export type Vertex = {
  /** in English, whatever the reader's language */
  name: string;
  /** the interaction term, display style */
  term: string;
  say: [string, string];
};
type FeynmanMath = {
  vertices: Record<VertexType, Vertex>;
  /** by the engine's particle key, plus "to" for the arrow of a reaction */
  particles: Record<string, string>;
};
let made: FeynmanMath | null = null;

/** the vertices and the particle names, as HTML */
export function feynmanMath(): FeynmanMath {
  made ??= {
    vertices: Object.fromEntries(
      (Object.keys(TERMS) as VertexType[]).map((k) => [
        k,
        {
          name: ABOUT[k].name,
          term: katex.renderToString(TERMS[k], {
            displayMode: true,
            output: "html",
            throwOnError: true,
          }),
          say: ABOUT[k].say.map(prose) as [string, string],
        },
      ]),
    ) as Record<VertexType, Vertex>,
    particles: Object.fromEntries(
      Object.entries({ ...PARTICLES, to: String.raw`\to` }).map(([k, tex]) => [k, inline(tex)]),
    ),
  };
  return made;
}
