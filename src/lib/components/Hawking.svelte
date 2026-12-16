<script lang="ts">
  import { untrack } from "svelte";
  import { i18n, t } from "$lib/i18n.svelte";
  import { LOOKS, createHawking } from "$lib/hawking/engine.js";
  import { UNIVERSES, universesOf } from "$lib/universes";
  import { sky } from "$lib/view.svelte";

  type Post = {
    slug: string;
    title: string;
    date: string;
    category: string | readonly string[];
    en?: { title: string };
  };
  let {
    posts,
    select = null,
    onOpen,
  }: {
    posts: Post[];
    select?: string | null;
    onOpen: (slug: string) => void;
  } = $props();

  let canvas: HTMLCanvasElement;
  let gl: HTMLCanvasElement;
  let stage: HTMLDivElement;
  let engine: ReturnType<typeof createHawking> | null = null;
  let liveText = $state("");
  let line = $state(-1);
  // the hole's own sky comes up over whatever was showing, then stands in for the page's
  let up = $state(false);

  $effect(() => {
    const params = new URLSearchParams(location.search);
    const e = untrack(() =>
      createHawking({
        canvas,
        gl,
        stage,
        // newest first: the newest post sits nearest the hole
        posts: posts.map((p) => ({
          slug: p.slug,
          title: p.title,
          titleEn: p.en?.title,
          date: p.date,
          lines: universesOf(p.category).map((u) => UNIVERSES.indexOf(u)),
        })),
        names: (lang: "ko" | "en") => UNIVERSES.map((u) => u[lang]),
        lang: i18n.lang,
        select,
        scale: Number(params.get("scale")) || undefined,
        perf: params.has("perf"),
        onOpen,
        onUniverse: (l: number) => (line = l),
        onLive: (text: string) => (liveText = text),
      }),
    );
    engine = e;
    requestAnimationFrame(() => (up = true));
    const covered = setTimeout(() => (sky.covered = true), 600);
    stage.focus({ preventScroll: true });
    return () => {
      clearTimeout(covered);
      sky.covered = false;
      e.destroy();
      engine = null;
    };
  });

  $effect(() => {
    const lang = i18n.lang;
    untrack(() => engine?.setLang(lang));
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  bind:this={stage}
  tabindex="0"
  role="application"
  aria-label={t("hawkingDiagram")}
  class="relative h-full w-full touch-none outline-none"
>
  <canvas
    bind:this={gl}
    class="absolute inset-0 transition-opacity duration-450 ease-out {up
      ? 'opacity-100'
      : 'opacity-0'}"
  ></canvas>
  <canvas bind:this={canvas} class="relative block"></canvas>
</div>
<!-- the universes: picking another falls through the horizon into it -->
<nav
  aria-label={t("universes")}
  class="pointer-events-none absolute inset-x-0 bottom-15 flex justify-center lg:bottom-7"
>
  <ul
    class="pointer-events-auto flex gap-1 text-[13px] font-medium"
    style="--here: rgb({LOOKS[Math.max(0, line)].ui})"
  >
    {#each UNIVERSES as u, i (u.key)}
      <li>
        <button
          type="button"
          aria-pressed={line === i}
          onclick={() => engine?.goTo(i)}
          class="rounded-full px-3 py-1.5 text-faint transition-colors duration-500 hover:text-ink aria-pressed:text-(--here)"
        >
          {u[i18n.lang]}
        </button>
      </li>
    {/each}
  </ul>
</nav>
<p class="sr-only" aria-live="polite">{liveText}</p>
