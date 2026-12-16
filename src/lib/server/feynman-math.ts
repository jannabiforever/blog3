import katex from "katex";

// The working written behind the Feynman view's branches, and the interaction term behind each
// kind of vertex, typeset here with KaTeX so the client gets finished HTML and never loads it.
// D_μ = ∂_μ − igA^a_μT^a throughout.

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
];

const TERMS = {
  qqg: String.raw`g\,\bar\psi\gamma^\mu T^a\psi\,A^a_\mu`,
  qqa: String.raw`eQ\,\bar\psi\gamma^\mu\psi\,A_\mu`,
  ggg: String.raw`-g\,\epsilon^{abc}\,(\partial_\mu A^a_\nu)\,A^{b\,\mu}A^{c\,\nu}`,
  gggg: String.raw`-\tfrac14\,g^2\,\epsilon^{eab}\epsilon^{ecd}\,A^a_\mu A^b_\nu A^{c\,\mu}A^{d\,\nu}`,
} as const;

export type VertexType = keyof typeof TERMS;

const render = (tex: string) =>
  katex.renderToString(tex, { displayMode: true, output: "html", throwOnError: true });

let made: { board: string[]; terms: Record<VertexType, string> } | null = null;

/** the board, numbered like a paper's equations, and the vertex terms, as HTML */
export function feynmanMath() {
  made ??= {
    board: BOARD.map((tex, i) => render(`${tex} \\qquad (2.${i + 1})`)),
    terms: Object.fromEntries(Object.entries(TERMS).map(([k, tex]) => [k, render(tex)])) as Record<
      VertexType,
      string
    >,
  };
  return made;
}
