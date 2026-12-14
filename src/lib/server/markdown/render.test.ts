import { describe, expect, it } from "vitest";
import { renderMarkdown } from "./render";

describe("renderMarkdown", () => {
  it("renders paragraphs and GFM tables", async () => {
    const html = await renderMarkdown("Hi **there**.\n\n| a | b |\n| - | - |\n| 1 | 2 |\n");
    expect(html).toContain("<strong>there</strong>");
    expect(html).toContain("<table>");
  });

  it("highlights fenced code with the same block + copy button as mdsvex", async () => {
    const html = await renderMarkdown("```rust\nfn main() {}\n```\n");
    expect(html).toContain('<div class="code-block"><pre class="shiki one-dark-pro"');
    expect(html).toContain('class="code-copy"');
    expect(html).not.toContain("language-rust");
  });

  it("renders inline and display math with KaTeX, leaving code alone", async () => {
    const html = await renderMarkdown(
      "Euler: $e^{i\\pi}+1=0$\n\n$$\\int_0^1 x\\,dx$$\n\n`$not math$`\n",
    );
    expect(html).toContain('class="katex"');
    expect(html).toContain('class="katex-display"');
    expect(html).toContain("<code>$not math$</code>");
  });
});
