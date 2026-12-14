import { defineMDSveXConfig as defineConfig, escapeSvelte } from "mdsvex";
import { renderCodeBlock, rehypeKatex } from "./src/lib/server/markdown/shared.js";

/**
 * Build-time pipeline for `src/post/*.md`. The highlighting and math pieces
 * live in `src/lib/server/markdown/shared.js` so posts published at runtime
 * (through the API) render identically.
 */

/** @type {import('mdsvex').MdsvexOptions} */
const config = defineConfig({
  extensions: [".md"],
  highlight: {
    highlighter: async (code, lang) => {
      const block = await renderCodeBlock(code, lang ?? undefined);
      return `{@html \`${escapeSvelte(block)}\`}`;
    },
  },
  // Escape braces in KaTeX output so Svelte doesn't read them as expressions.
  rehypePlugins: [[rehypeKatex, { escapeBraces: true }]],
});

export default config;
