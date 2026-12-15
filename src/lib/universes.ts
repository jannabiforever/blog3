// The four universes on the home diagram, one beyond each edge of Main.
// A post's free-form `category` picks its universe; anything unrecognised lands in Thoughts.

export type Edge = "U" | "L" | "R" | "D";

export interface Universe {
  key: "physics" | "math" | "dev" | "thoughts";
  /** Which edge of Main leads here (U = upper-right, L = upper-left, R = lower-right, D = lower-left). */
  edge: Edge;
  ko: string;
  en: string;
  aliases: readonly string[];
}

export const UNIVERSES: readonly Universe[] = [
  { key: "physics", edge: "U", ko: "물리", en: "Physics", aliases: ["물리", "physics"] },
  { key: "math", edge: "L", ko: "수학", en: "Math", aliases: ["수학", "math", "mathematics"] },
  {
    key: "dev",
    edge: "R",
    ko: "개발",
    en: "Dev",
    aliases: ["개발", "dev", "development", "software", "programming", "code"],
  },
  {
    key: "thoughts",
    edge: "D",
    ko: "생각",
    en: "Thoughts",
    aliases: ["생각", "thoughts", "thought", "essay", "일상", "daily", "life"],
  },
];

export type UniverseKey = Universe["key"];

/** A post's tags, whether its frontmatter gave one or several. */
export const categoriesOf = (category: string | readonly string[]): string[] =>
  (typeof category === "string" ? [category] : [...category]).map((c) => c.trim()).filter(Boolean);

/** Every universe a post belongs to, in tag order, without repeats. */
export const universesOf = (category: string | readonly string[]): Universe[] => [
  ...new Set(categoriesOf(category).map(universeOf)),
];

/** The post's home universe: its first tag's. */
export const homeUniverseOf = (category: string | readonly string[]): Universe =>
  universeOf(categoriesOf(category)[0] ?? "");

export function universeOf(category: string): Universe {
  const c = category.trim().toLowerCase();
  return UNIVERSES.find((u) => u.aliases.includes(c)) ?? UNIVERSES[UNIVERSES.length - 1];
}
