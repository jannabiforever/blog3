// Which physics view of the posts the home page shows. The reader's pick is remembered in this
// browser; a link can ask for one with ?view=feynman.

export type View = "penrose" | "feynman" | "hawking";
export const VIEWS: readonly View[] = ["penrose", "feynman", "hawking"];

export const view = $state({ current: "penrose" as View, ready: false });

const isView = (v: unknown): v is View => VIEWS.includes(v as View);

export function initView(): void {
  if (view.ready) return;
  const asked = /[?&]view=(\w+)/.exec(location.search)?.[1];
  let stored: string | null = null;
  try {
    stored = localStorage.getItem("view");
  } catch {
    /* storage blocked */
  }
  view.current = isView(asked) ? asked : isView(stored) ? stored : "penrose";
  view.ready = true;
}

export function setView(v: View): void {
  view.current = v;
  try {
    localStorage.setItem("view", v);
  } catch {
    /* storage blocked */
  }
}

// The night sky behind every page keeps twinkling on its own canvas. A view that covers the whole
// screen with its own sky says so here, and the one behind stops drawing meanwhile.
export const sky = $state({ covered: false });
