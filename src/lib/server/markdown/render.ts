import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";
import { visit } from "unist-util-visit";
import type { Element, ElementContent, Root } from "hast";
import { renderCodeBlock, rehypeKatex } from "./shared.js";

/**
 * Runtime Markdown → HTML for posts published through the API.
 *
 * Build-time posts go through mdsvex; this mirrors its output (same Shiki
 * code blocks with the copy button, same KaTeX math) so both kinds of post
 * look identical inside `Prose.svelte`. Raw HTML in the body is passed
 * through, as mdsvex does — only the credential holder can publish.
 */

function textOf(node: ElementContent): string {
  if (node.type === "text") return node.value;
  if (node.type === "element") return node.children.map(textOf).join("");
  return "";
}

/** Replace every fenced `<pre><code class="language-x">` with the Shiki block. */
function rehypeShiki() {
  return async (tree: Root) => {
    const jobs: Promise<void>[] = [];
    visit(tree, "element", (node: Element, index, parent) => {
      if (node.tagName !== "pre" || !parent || typeof index !== "number") return;
      const code = node.children.find(
        (c): c is Element => c.type === "element" && c.tagName === "code",
      );
      if (!code) return;

      const classes = Array.isArray(code.properties.className) ? code.properties.className : [];
      const langClass = classes.map(String).find((c) => c.startsWith("language-"));
      const lang = langClass?.slice("language-".length);
      const source = textOf(code).replace(/\n$/, "");

      jobs.push(
        renderCodeBlock(source, lang).then((html) => {
          // `raw` nodes are emitted verbatim by rehype-stringify (allowDangerousHtml).
          (parent.children as unknown[])[index] = { type: "raw", value: html };
        }),
      );
    });
    await Promise.all(jobs);
  };
}

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeShiki)
  .use(rehypeKatex)
  .use(rehypeStringify, { allowDangerousHtml: true });

/** Render a post body (frontmatter already stripped) to HTML. */
export async function renderMarkdown(body: string): Promise<string> {
  return String(await processor.process(body));
}
