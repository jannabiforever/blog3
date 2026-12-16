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

const ABOUT: Record<VertexType, { name: [string, string]; say: [string, string] }> = {
  qqg: {
    name: ["강한 상호작용 · 쿼크–글루온", "Strong · quark–gluon"],
    say: [
      "쿼크가 글루온을 내거나 흡수하고, 글루온은 쿼크쌍이 된다. 색이 $T^a$만큼 돈다.",
      "A quark emits or absorbs a gluon, or a gluon turns into a pair; colour turns by $T^a$.",
    ],
  },
  ggg: {
    name: ["강한 상호작용 · 세 글루온", "Strong · three gluons"],
    say: [
      "글루온이 글루온과 직접 붙는다. $SU(3)$가 비가환이라 $-\\tfrac14 G^a_{\\mu\\nu}G^{a\\,\\mu\\nu}$에서 나오는 항.",
      "Gluons couple to gluons directly: the non-abelian part of $-\\tfrac14 G^a_{\\mu\\nu}G^{a\\,\\mu\\nu}$.",
    ],
  },
  gggg: {
    name: ["강한 상호작용 · 네 글루온", "Strong · four gluons"],
    say: [
      "$-\\tfrac14 G^a_{\\mu\\nu}G^{a\\,\\mu\\nu}$의 $g_s^2$ 차수 항. 네 글루온이 한 점에서 만난다.",
      "The $g_s^2$ piece of $-\\tfrac14 G^a_{\\mu\\nu}G^{a\\,\\mu\\nu}$: four gluons meet at one point.",
    ],
  },
  ffa: {
    name: ["전자기 상호작용", "Electromagnetic"],
    say: [
      "전하 $Q_f$를 가진 페르미온이 광자와 붙는다. 맛은 바뀌지 않는다.",
      "A fermion of charge $Q_f$ couples to the photon. Flavour stays.",
    ],
  },
  ffZ: {
    name: ["약한 상호작용 · 중성 흐름", "Weak · neutral current"],
    say: [
      "$Z$는 맛을 바꾸지 않고 붙는다. 중성미자도 여기에는 붙는다. $g_V^f = T_3^f - 2Q_f\\sin^2\\theta_W$, $g_A^f = T_3^f$.",
      "The $Z$ couples without changing flavour, to neutrinos too. $g_V^f = T_3^f - 2Q_f\\sin^2\\theta_W$, $g_A^f = T_3^f$.",
    ],
  },
  lnW: {
    name: ["약한 상호작용 · 전하 흐름 (렙톤)", "Weak · charged current (leptons)"],
    say: [
      "$W$가 전하 렙톤 $\\ell$과 그 중성미자 $\\nu_\\ell$을 잇는다. 왼손 성분만 참여한다.",
      "The $W$ joins a charged lepton $\\ell$ to its neutrino $\\nu_\\ell$. Only left-handed parts take part.",
    ],
  },
  qqW: {
    name: ["약한 상호작용 · 전하 흐름 (쿼크)", "Weak · charged current (quarks)"],
    say: [
      "$W$가 위 쿼크 $u_i$와 아래 쿼크 $d_j$를 잇는다. 세대가 섞이는 정도는 CKM 행렬 $V_{ij}$가 정한다.",
      "The $W$ joins an up-type quark $u_i$ to a down-type $d_j$; the CKM matrix $V_{ij}$ sets the mixing.",
    ],
  },
  ffH: {
    name: ["유카와 결합", "Yukawa coupling"],
    say: [
      "힉스는 질량 $m_f$에 비례해 페르미온과 붙는다. $v \\approx 246\\,\\text{GeV}$.",
      "The Higgs couples to a fermion in proportion to its mass $m_f$. $v \\approx 246\\,\\text{GeV}$.",
    ],
  },
  WWa: {
    name: ["전기약 게이지 결합", "Electroweak gauge coupling"],
    say: [
      "$W$는 전하가 있어서 광자와 붙는다. $W^\\pm_{\\mu\\nu} = \\partial_\\mu W^\\pm_\\nu - \\partial_\\nu W^\\pm_\\mu$.",
      "The $W$ is charged, so it couples to the photon. $W^\\pm_{\\mu\\nu} = \\partial_\\mu W^\\pm_\\nu - \\partial_\\nu W^\\pm_\\mu$.",
    ],
  },
  WWZ: {
    name: ["전기약 게이지 결합", "Electroweak gauge coupling"],
    say: [
      "$SU(2)_L$이 비가환이라 생기는 게이지 보손끼리의 결합. $Z_{\\mu\\nu} = \\partial_\\mu Z_\\nu - \\partial_\\nu Z_\\mu$.",
      "Gauge bosons coupling to each other, because $SU(2)_L$ is non-abelian. $Z_{\\mu\\nu} = \\partial_\\mu Z_\\nu - \\partial_\\nu Z_\\mu$.",
    ],
  },
  WWH: {
    name: ["힉스–W 결합", "Higgs–W coupling"],
    say: [
      "$W$가 질량을 얻는 바로 그 항에서 나온다. $m_W = \\tfrac12 g v$.",
      "From the very term that gives the $W$ its mass. $m_W = \\tfrac12 g v$.",
    ],
  },
  ZZH: {
    name: ["힉스–Z 결합", "Higgs–Z coupling"],
    say: [
      "$Z$가 질량을 얻는 항에서 나온다. $m_Z = m_W / \\cos\\theta_W$.",
      "From the term that gives the $Z$ its mass. $m_Z = m_W / \\cos\\theta_W$.",
    ],
  },
  HHH: {
    name: ["힉스 자체 결합", "Higgs self-coupling"],
    say: [
      "퍼텐셜 $V(\\phi) = -\\mu^2\\phi^\\dagger\\phi + \\lambda(\\phi^\\dagger\\phi)^2$을 진공 기댓값 $v$ 주변에서 전개하면 나온다.",
      "From expanding $V(\\phi) = -\\mu^2\\phi^\\dagger\\phi + \\lambda(\\phi^\\dagger\\phi)^2$ about the vacuum value $v$.",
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
  name: [string, string];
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
