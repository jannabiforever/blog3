// Machine translation of a post's Korean source into its English version.
// Kept free of SvelteKit aliases: the Netlify background function imports it directly.
import { createHash } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import matter from "gray-matter";

export const sourceHash = (raw: string) =>
  createHash("sha256").update(raw).digest("hex").slice(0, 16);

/** Whether the stored English version should be (re)made for this Korean source. */
export function needsTranslation(
  raw: string,
  existing: { machineSource?: string } | null,
): boolean {
  if (matter(raw, {}).data.draft === true) return false;
  if (existing === null) return true;
  if (existing.machineSource === undefined) return false; // written by hand: never overwrite
  return existing.machineSource !== sourceHash(raw);
}

const SYSTEM = `You translate posts on a personal Korean tech blog (physics, math, software, essays) into English.

Write natural English that a native-speaking engineer or physicist would write; keep the author's voice and level of formality. Translate prose only. Leave these exactly as they are: code blocks and inline code, LaTeX math between $ or $$, URLs, image and link targets, HTML tags, and Markdown structure (headings, lists, tables, emphasis). Translate link text and image alt text. Keep English terms the author already wrote in English. Do not add notes, summaries or commentary.`;

const SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    body: { type: "string" },
  },
  required: ["title", "body"],
  additionalProperties: false,
} as const;

/** Returns the English version's Markdown (title-only frontmatter plus body). */
export async function translatePost(raw: string, apiKey: string): Promise<string> {
  const { data, content } = matter(raw, {});
  const client = new Anthropic({ apiKey });

  const message = await client.beta.messages
    .stream({
      model: "claude-opus-5-5",
      max_tokens: 64000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `Translate this post. Return the English title and the English Markdown body.\n\n<title>${String(data.title ?? "")}</title>\n<body>\n${content.trim()}\n</body>`,
        },
      ],
    })
    .finalMessage();

  if (message.stop_reason === "refusal") throw new Error("Claude declined to translate this post");
  if (message.stop_reason === "max_tokens") throw new Error("Translation was cut off (too long)");
  const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  const out = JSON.parse(text) as { title: string; body: string };
  if (!out.title?.trim() || !out.body?.trim()) throw new Error("Empty translation");

  return matter.stringify(`\n${out.body.trim()}\n`, {
    title: out.title.trim(),
    machine: true,
    source: sourceHash(raw),
  });
}
