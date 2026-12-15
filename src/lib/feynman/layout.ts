// The Feynman view: every universe is a particle line running forward in time, and every post
// is a vertex. A propagator joins the post to each universe it is tagged with, so a post with
// several tags is where those lines interact.
//
// Coordinates here are abstract: s runs along time (one step per post, oldest first, lines from
// 0 to n + 1), q runs across the lines (line k sits at q = k). The engine maps them to pixels.

export interface Vertex {
  /** index into the posts given, oldest first */
  post: number;
  s: number;
  q: number;
  /** where each propagator meets its universe line */
  legs: { line: number; s: number }[];
}

/** How far a one-tag post sits off its line, in line gaps. */
export const OFF = 0.42;
/** How much the legs of a many-tag post lean apart: time steps per line gap they cross. */
export const FAN = 0.3;

/**
 * Vertices for posts given oldest first, each with the universe lines (0..lines-1) it is tagged
 * with. A one-tag post hangs off its line, alternating sides so neighbours never face each other;
 * a many-tag post sits between its lines, its legs leaning at different angles so that two legs
 * going the same way never lie on top of each other.
 */
export function layout(posts: readonly (readonly number[])[], lines = 4): Vertex[] {
  const count = Array.from({ length: lines }, () => 0);
  return posts.map((tags, i) => {
    const s = i + 1;
    const own = [...new Set(tags)].filter((l) => l >= 0 && l < lines).sort((a, b) => a - b);
    if (own.length <= 1) {
      const line = own[0] ?? lines - 1;
      // the outer lines hang their posts outward first, where nothing else is drawn
      const first = line === 0 ? -1 : 1;
      const side = count[line]++ % 2 === 0 ? first : -first;
      return { post: i, s, q: line + side * OFF, legs: [{ line, s }] };
    }
    const mean = own.reduce((a, b) => a + b, 0) / own.length;
    // a vertex sitting exactly on a line would read as touching it: move it between two lines
    const q = Number.isInteger(mean) ? mean + 0.5 : mean;
    const legs = own.map((line, k) => ({
      line,
      s: s + (k - (own.length - 1) / 2) * FAN * Math.abs(line - q),
    }));
    return { post: i, s, q, legs };
  });
}
