<script lang="ts">
  // The home page's only chrome: language on the left, socials on the right.
  import { i18n, setLang, t, type Lang } from "$lib/i18n.svelte";
  import { site } from "$lib/config";

  const langs: Lang[] = ["en", "ko"];
</script>

<div
  role="group"
  aria-label={t("language")}
  class="fixed top-4.5 left-5 z-10 flex items-center gap-0.5 text-[12px] font-medium tracking-[0.1em] text-faint"
>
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

<nav aria-label="Social" class="fixed top-4.5 right-5 z-10 flex items-center gap-0.5">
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
