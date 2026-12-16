<script lang="ts">
  import { untrack } from "svelte";
  import { i18n, t } from "$lib/i18n.svelte";
  import { createFeynman } from "$lib/feynman/engine.js";
  import { UNIVERSES, universesOf } from "$lib/universes";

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
  }: { posts: Post[]; select?: string | null; onOpen: (slug: string) => void } = $props();

  let canvas: HTMLCanvasElement;
  let paper: HTMLCanvasElement;
  // the sheet is laid over the sky first, then the pencil starts
  let laid = $state(false);
  let stage: HTMLDivElement;
  let engine: ReturnType<typeof createFeynman> | null = null;
  let liveText = $state("");
  let line = $state(-1);

  $effect(() => {
    const e = untrack(() =>
      createFeynman({
        canvas,
        paper,
        delay: 0.35,
        stage,
        // oldest first: time runs forward along the lines
        posts: [...posts].reverse().map((p) => ({
          slug: p.slug,
          title: p.title,
          titleEn: p.en?.title,
          date: p.date,
          lines: universesOf(p.category).map((u) => UNIVERSES.indexOf(u)),
        })),
        names: (lang: "ko" | "en") => UNIVERSES.map((u) => u[lang]),
        lang: i18n.lang,
        select,
        onOpen,
        onUniverse: (l: number) => (line = l),
        onLive: (text: string) => (liveText = text),
      }),
    );
    engine = e;
    requestAnimationFrame(() => (laid = true));
    stage.focus({ preventScroll: true });
    return () => {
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
  aria-label={t("feynmanDiagram")}
  class="relative h-full w-full touch-none outline-none"
>
  <canvas
    bind:this={paper}
    class="absolute inset-0 transition-opacity duration-350 ease-out {laid
      ? 'opacity-100'
      : 'opacity-0'}"
  ></canvas>
  <canvas bind:this={canvas} class="relative block"></canvas>
</div>
<!-- the universes: picking another sends a gluon from the selected post over to its strand -->
<nav
  aria-label={t("universes")}
  class="pointer-events-none absolute inset-x-0 bottom-5 flex justify-center sm:bottom-7"
>
  <ul class="pointer-events-auto flex gap-1 text-[13px] font-medium">
    {#each UNIVERSES as u, i (u.key)}
      <li>
        <button
          type="button"
          aria-pressed={line === i}
          onclick={() => engine?.goTo(i)}
          class="rounded-full px-3 py-1.5 text-[rgba(56,52,58,.6)] transition-colors hover:text-[#1c1a1f] aria-pressed:text-[#be4628]"
        >
          {u[i18n.lang]}
        </button>
      </li>
    {/each}
  </ul>
</nav>
<p class="sr-only" aria-live="polite">{liveText}</p>
