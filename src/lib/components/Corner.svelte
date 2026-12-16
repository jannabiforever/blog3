<script lang="ts">
  // The home page's only chrome: language and the view of the posts on the left, socials on
  // the right. On a phone the views open in a dialog instead of sitting under the language.
  import { i18n, setLang, t, type Lang } from "$lib/i18n.svelte";
  import { site } from "$lib/config";
  import { VIEWS, setView, view, type View } from "$lib/view.svelte";

  const langs: Lang[] = ["en", "ko"];
  // each view is named for its physicist, whose portrait sits behind the name (credits in
  // static/views/CREDITS.md)
  const portrait: Record<View, string> = {
    penrose: "/views/penrose.jpg",
    feynman: "/views/feynman.jpg",
    hawking: "/views/hawking.jpg",
  };

  let dialog: HTMLDialogElement;

  // the Feynman view is drawn on paper, where the night palette's light text would vanish
  const ink = $derived(
    view.current === "feynman"
      ? "--color-faint: rgba(56,52,58,.62); --color-faint-3: rgba(56,52,58,.45); --color-ink: #1c1a1f; --color-accent: #be4628; --entry-veil: rgba(236,230,217,.86); --entry-ink: rgba(40,36,42,.86);"
      : "",
  );

  function pick(v: View) {
    setView(v);
    dialog?.close();
  }
</script>

{#snippet face(v: View, size: string, lit = false)}
  <span
    aria-hidden="true"
    class="face pointer-events-none absolute inset-y-0 right-0 bg-cover bg-[50%_22%] opacity-45 grayscale transition-opacity duration-200 [mask-image:linear-gradient(to_right,transparent,#000_70%)] group-hover:opacity-70 group-focus-visible:opacity-70 group-aria-pressed:opacity-80 {size} {lit
      ? 'opacity-80'
      : ''}"
    style="background-image: url({portrait[v]})"
  ></span>
{/snippet}

<div class="fixed top-4.5 left-5 z-10 text-[12px] font-medium text-faint" style={ink}>
  <div role="group" aria-label={t("language")} class="flex items-center gap-0.5 tracking-widest">
    {#each langs as l, i (l)}
      {#if i > 0}<span aria-hidden="true">/</span>{/if}
      <button
        type="button"
        aria-pressed={i18n.lang === l}
        onclick={() => setLang(l)}
        class="px-1.5 py-2.5 uppercase transition-colors hover:text-ink aria-pressed:text-accent"
      >
        {l}
      </button>
    {/each}
  </div>

  <ul aria-label={t("view")} class="mt-2 ml-1 hidden flex-col gap-2 sm:flex">
    {#each VIEWS as v (v)}
      <li>
        <button
          type="button"
          aria-pressed={view.current === v}
          onclick={() => setView(v)}
          class="entry group relative block overflow-hidden rounded-[22px] border border-faint-3 text-left hover:border-faint hover:text-ink focus-visible:border-faint focus-visible:text-ink aria-pressed:border-accent aria-pressed:text-accent"
        >
          {@render face(v, "")}
          <span class="absolute top-0 left-3.5 flex h-[42px] items-center">{t(v)}</span>
          <span
            class="about absolute top-[38px] left-3.5 w-[236px] text-[12.5px] leading-[19px] font-normal whitespace-pre-line"
            >{t(`${v}Bio`)}</span
          >
        </button>
      </li>
    {/each}
  </ul>

  <button
    type="button"
    aria-haspopup="dialog"
    onclick={() => dialog.showModal()}
    class="group relative mt-2 ml-1 flex h-11 w-[124px] items-center gap-1.5 overflow-hidden rounded-full border border-accent px-3.5 text-accent sm:hidden"
  >
    <span class="sr-only">{t("view")}:</span>
    {@render face(view.current, "w-[70%]", true)}
    <span class="relative">{t(view.current)}</span>
    <svg
      width="9"
      height="9"
      viewBox="0 0 10 10"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      stroke-width="1.4"
      class="relative"><path d="M2 3.5l3 3 3-3" /></svg
    >
  </button>
</div>

<dialog
  bind:this={dialog}
  aria-label={t("view")}
  onclick={(e) => e.target === dialog && dialog.close()}
  class="m-auto w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-hair bg-bg/95 p-2 text-ink backdrop:bg-black/60 backdrop:backdrop-blur-[2px]"
>
  <ul class="flex flex-col gap-2">
    {#each VIEWS as v (v)}
      <li>
        <button
          type="button"
          aria-pressed={view.current === v}
          onclick={() => pick(v)}
          class="group relative flex min-h-24 w-full flex-col justify-center gap-1.5 overflow-hidden rounded-[30px] border border-hair px-5 py-4 text-left transition-colors aria-pressed:border-accent aria-pressed:text-accent"
        >
          {@render face(v, "w-[44%]")}
          <span class="relative text-[15px]">{t(v)}</span>
          <span
            class="relative max-w-[240px] text-[12.5px] leading-[19px] font-normal whitespace-pre-line text-secondary"
            >{t(`${v}Bio`)}</span
          >
        </button>
      </li>
    {/each}
  </ul>
</dialog>

<nav aria-label="Social" class="fixed top-4.5 right-5 z-10 flex items-center gap-0.5" style={ink}>
  <a
    href={site.social.github}
    rel="me external noopener"
    target="_blank"
    aria-label="GitHub"
    class="flex p-2 text-faint transition-colors hover:text-ink"
  >
    <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"
      ><path
        d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
      /></svg
    >
  </a>
  <a
    href={site.social.instagram}
    rel="me external noopener"
    target="_blank"
    aria-label="Instagram"
    class="flex p-2 text-faint transition-colors hover:text-ink"
  >
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      ><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4.2" /><circle
        cx="17.4"
        cy="6.6"
        r="1"
        fill="currentColor"
        stroke="none"
      /></svg
    >
  </a>
</nav>

<style>
  /* A view button opens into a two-line entry on its physicist: under the pointer, under the
     keyboard's focus, and, where nothing can hover, for the view that is chosen. `--open` runs
     0 to 1 and every size follows it, so the three ways in share one set of numbers. */
  .entry {
    --open: 0;
    width: calc(124px + 224px * var(--open));
    height: calc(44px + 50px * var(--open));
    background: color-mix(
      in srgb,
      var(--entry-veil, rgb(5 4 7 / 0.8)) calc(100% * var(--open)),
      transparent
    );
    transition:
      width 0.32s cubic-bezier(0.2, 0.8, 0.2, 1),
      height 0.32s cubic-bezier(0.2, 0.8, 0.2, 1),
      background-color 0.2s,
      border-color 0.2s,
      color 0.2s;
  }
  .entry:focus-visible {
    --open: 1;
  }
  @media (hover: hover) {
    .entry:hover {
      --open: 1;
    }
  }
  @media (hover: none) {
    .entry[aria-pressed="true"] {
      --open: 1;
    }
  }
  .entry .face {
    width: calc(87px + 49px * var(--open));
    transition:
      width 0.32s cubic-bezier(0.2, 0.8, 0.2, 1),
      opacity 0.2s;
  }
  .about {
    color: var(--entry-ink, rgba(214, 207, 197, 0.85));
    opacity: var(--open);
    transform: translateY(calc(5px * (1 - var(--open))));
    transition:
      opacity 0.22s,
      transform 0.32s cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  @media (prefers-reduced-motion: reduce) {
    .entry,
    .entry .face,
    .about {
      transition: none;
    }
  }
</style>
