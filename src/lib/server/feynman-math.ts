import katex from "katex";

// The working written behind the Feynman view's branches, and the interaction term behind each
// kind of vertex, typeset here with KaTeX so the client gets finished HTML and never loads it.
// The board works in SU(2) with D_μ = ∂_μ − igA^a_μT^a; the vertex terms are the Standard Model's.

const BOARD = [
  String.raw`\langle f\,|\,i\rangle = \int \mathcal{D}\bar\psi\,\mathcal{D}\psi\,\mathcal{D}A\;
    e^{\,i\int d^4x\,\mathcal{L}[\bar\psi,\psi,A]}`,
  String.raw`\mathcal{L} = \bar\psi\,(i\gamma^\mu D_\mu - m)\,\psi
    - \tfrac14\,F^a_{\mu\nu}F^{a\,\mu\nu}`,
  String.raw`D_\mu = \partial_\mu - i g\,A^a_\mu T^a`,
  String.raw`T^a = \tfrac12\,\sigma^a, \qquad [\,T^a, T^b\,] = i\,\epsilon^{abc}\,T^c`,
  String.raw`\sigma^1 = \begin{pmatrix}0&1\\1&0\end{pmatrix},\quad
    \sigma^2 = \begin{pmatrix}0&-i\\i&0\end{pmatrix},\quad
    \sigma^3 = \begin{pmatrix}1&0\\0&-1\end{pmatrix}`,
  String.raw`F^a_{\mu\nu} = \partial_\mu A^a_\nu - \partial_\nu A^a_\mu
    + g\,\epsilon^{abc} A^b_\mu A^c_\nu`,
  String.raw`\operatorname{Tr}\,(T^aT^b) = \tfrac12\,\delta^{ab}, \qquad
    T^aT^a = \tfrac34\,\mathbf{1}`,
  String.raw`Z[J] = \int \mathcal{D}A\; e^{\,iS[A] + i\int J\cdot A}`,
  String.raw`\widetilde{D}^{ab}_{\mu\nu}(k) = \frac{-i\,g_{\mu\nu}\,\delta^{ab}}{k^2 + i\varepsilon}`,
  String.raw`\widetilde{S}(p) = \frac{i\,(\not{p} + m)}{p^2 - m^2 + i\varepsilon}`,
  String.raw`SU(3)_C \times SU(2)_L \times U(1)_Y`,
  String.raw`V(\phi) = -\mu^2\,\phi^\dagger\phi + \lambda\,(\phi^\dagger\phi)^2`,
  String.raw`m_W = \tfrac12\,g\,v, \qquad m_Z = \frac{m_W}{\cos\theta_W}`,
  String.raw`\mathcal{L}_Y = -\,y_f\,\bar\psi_L\,\phi\,\psi_R + \text{h.c.}`,
];

const TERMS = {
  qqg: String.raw`g_s\,\bar q\,\gamma^\mu T^a q\,G^a_\mu`,
  ggg: String.raw`-g_s\,f^{abc}\,(\partial_\mu G^a_\nu)\,G^{b\,\mu}G^{c\,\nu}`,
  gggg: String.raw`-\tfrac14\,g_s^2\,f^{eab}f^{ecd}\,G^a_\mu G^b_\nu G^{c\,\mu}G^{d\,\nu}`,
  ffa: String.raw`e\,Q_f\,\bar f\gamma^\mu f\,A_\mu`,
  ffZ: String.raw`\frac{g}{2\cos\theta_W}\,\bar f\gamma^\mu\,(g_V^f - g_A^f\gamma^5)\,f\,Z_\mu`,
  lnW: String.raw`\frac{g}{\sqrt2}\,\bar\nu_{\ell L}\gamma^\mu\,\ell_L\,W^+_\mu + \text{h.c.}`,
  qqW: String.raw`\frac{g}{\sqrt2}\,V_{ij}\,\bar u_{iL}\gamma^\mu d_{jL}\,W^+_\mu + \text{h.c.}`,
  ffH: String.raw`-\frac{m_f}{v}\,\bar f f\,H`,
  WWa: String.raw`ie\,\big(W^+_{\mu\nu}W^{-\mu}A^\nu - W^-_{\mu\nu}W^{+\mu}A^\nu
    + F_{\mu\nu}W^{+\mu}W^{-\nu}\big)`,
  WWZ: String.raw`ig\cos\theta_W\,\big(W^+_{\mu\nu}W^{-\mu}Z^\nu - W^-_{\mu\nu}W^{+\mu}Z^\nu
    + Z_{\mu\nu}W^{+\mu}W^{-\nu}\big)`,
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

const render = (tex: string) =>
  katex.renderToString(tex, { displayMode: true, output: "html", throwOnError: true });

type FeynmanMath = {
  board: string[];
  terms: Record<VertexType, string>;
  particles: Record<string, string>;
};
let made: FeynmanMath | null = null;

/** the board, the vertex terms and the particle names, as HTML */
export function feynmanMath(): FeynmanMath {
  made ??= {
    board: BOARD.map(render),
    terms: Object.fromEntries(Object.entries(TERMS).map(([k, tex]) => [k, render(tex)])) as Record<
      VertexType,
      string
    >,
    particles: Object.fromEntries(
      Object.entries(PARTICLES).map(([k, tex]) => [
        k,
        katex.renderToString(tex, { output: "html", throwOnError: true }),
      ]),
    ),
  };
  return made;
}
