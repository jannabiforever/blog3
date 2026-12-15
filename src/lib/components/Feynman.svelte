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
<p class="sr-only" aria-live="polite">{liveText}</p>
