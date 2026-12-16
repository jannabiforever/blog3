// The Feynman view shows one universe at a time as a single particle line (a strand) running
// forward in time. Its posts are vertices on the strand, one time step apart, oldest first; each
// sends a photon out to where its title is written.

export interface StrandPost {
  /** index into the posts given, oldest first */
  post: number;
  /** time along the strand: 1 for its oldest post, then one step each */
  s: number;
  /** which side of the strand the title hangs on */
  side: 1 | -1;
}

/**
 * The posts of one universe (`line`) on its strand, from every post's universes (oldest first).
 * Titles alternate sides, starting on `first`, so neighbours never face each other, unless
 * `alternate` is off (a narrow screen, where they all hang on the roomy side).
 */
export function strand(
  posts: readonly (readonly number[])[],
  line: number,
  alternate = true,
  first: 1 | -1 = -1,
): StrandPost[] {
  const out: StrandPost[] = [];
  posts.forEach((lines, post) => {
    if (!lines.includes(line)) return;
    const side = !alternate ? 1 : out.length % 2 === 0 ? first : (-first as 1 | -1);
    out.push({ post, s: out.length + 1, side });
  });
  return out;
}

/** The strand item nearest in time to the given post (by its place among all posts). */
export function nearest(items: readonly StrandPost[], post: number): number {
  let best = -1;
  let bd = Infinity;
  items.forEach((it, i) => {
    const d = Math.abs(it.post - post);
    if (d < bd || (d === bd && it.post > items[best].post)) {
      bd = d;
      best = i;
    }
  });
  return best;
}
