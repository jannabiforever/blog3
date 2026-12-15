export const EMOJIS = ["👍", "❤️", "🎉", "🤔", "👀"] as const;
export type Emoji = (typeof EMOJIS)[number];

export type ReactionDoc = Partial<Record<Emoji, number[]>>;

export const isEmoji = (value: unknown): value is Emoji =>
  typeof value === "string" && (EMOJIS as readonly string[]).includes(value);

export function toggleReaction(doc: ReactionDoc, emoji: Emoji, userId: number): ReactionDoc {
  const users = doc[emoji] ?? [];
  const next = users.includes(userId) ? users.filter((u) => u !== userId) : [...users, userId];
  return { ...doc, [emoji]: next };
}

export interface ReactionSummary {
  counts: Record<Emoji, number>;
  mine: Emoji[];
}

export function summarize(doc: ReactionDoc | null, userId: number | null): ReactionSummary {
  const counts = Object.fromEntries(EMOJIS.map((e) => [e, doc?.[e]?.length ?? 0])) as Record<
    Emoji,
    number
  >;
  const mine = userId === null ? [] : EMOJIS.filter((e) => doc?.[e]?.includes(userId));
  return { counts, mine };
}
