import { createHighlighter } from "shiki";
import { visit, SKIP } from "unist-util-visit";
import katex from "katex";

const CODE_THEME = "one-dark-pro";

const COPY_ICON = `<svg class="i-copy" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
const CHECK_ICON = `<svg class="i-check" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;
const COPY_BUTTON = `<button type="button" class="code-copy" title="Copy" aria-label="Copy code">${COPY_ICON}${CHECK_ICON}</button>`;

export const LANGS = [
  "rust",
  "typescript",
  "javascript",
  "bash",
  "python",
  "toml",
  "sql",
  "c",
  "go",
  "json",
  "jsonc",
  "yaml",
  "css",
  "html",
  "svelte",
  "diff",
];

/** @type {ReturnType<typeof createHighlighter> | undefined} */
let highlighterPromise;
function getHighlighter() {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighter({
      themes: [CODE_THEME],
      langs: LANGS,
    });
  }
  return highlighterPromise;
}

/**
 * @param {string} code
 * @param {string} [lang]
 * @returns {Promise<string>}
 */
export async function renderCodeBlock(code, lang = "text") {
  const hl = await getHighlighter();
  const language = hl.getLoadedLanguages().includes(lang) ? lang : "text";
  const html = hl.codeToHtml(code, { lang: language, theme: CODE_THEME });
  return `<div class="code-block">${html}${COPY_BUTTON}</div>`;
}

// mdsvex 0.12 bundles the legacy (pre-micromark) remark parser, so
// remark-math's micromark extension never fires; math is rendered at the
// rehype stage instead.
const MATH = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;

/** @param {string} html */
function escapeBraces(html) {
  return html.replace(/{/g, "&#123;").replace(/}/g, "&#125;");
}

/** @param {{ escapeBraces?: boolean }} [options] */
export function rehypeKatex(options = {}) {
  const escape = options.escapeBraces ?? false;
  /** @param {any} tree */
  return (tree) => {
    visit(tree, "text", (/** @type {any} */ node, index, /** @type {any} */ parent) => {
      if (!parent || typeof index !== "number") return;
      if (parent.type === "element" && (parent.tagName === "code" || parent.tagName === "pre"))
        return;
      const value = node.value;
      if (!value.includes("$")) return;

      const out = [];
      let last = 0;
      let match;
      MATH.lastIndex = 0;
      while ((match = MATH.exec(value))) {
        if (match.index > last) out.push({ type: "text", value: value.slice(last, match.index) });
        const display = match[1] != null;
        const tex = (match[1] ?? match[2]).trim();
        const html = katex.renderToString(tex, {
          displayMode: display,
          throwOnError: false,
        });
        out.push({ type: "raw", value: escape ? escapeBraces(html) : html });
        last = MATH.lastIndex;
      }
      if (out.length === 0) return;
      if (last < value.length) out.push({ type: "text", value: value.slice(last) });

      parent.children.splice(index, 1, ...out);
      return [SKIP, index + out.length];
    });
  };
}
