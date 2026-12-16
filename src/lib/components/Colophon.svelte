<script lang="ts">
  // Bottom right of every page: the copyright and, beside it, the one thing a reader can do about
  // who they are. A guest signs in with GitHub; the owner starts a post.
  import { page } from "$app/state";
  import { resolve } from "$app/paths";
  import { t } from "$lib/i18n.svelte";
  import { askMe, viewer } from "$lib/me.svelte";
  import { view } from "$lib/view.svelte";

  // fixed to the corner where the page fills the screen (home); at the end of a page that scrolls
  let { fixed = false }: { fixed?: boolean } = $props();

  $effect(() => askMe());

  // the Feynman view is drawn on paper, where the night palette's light text would vanish: there
  // the copyright is graphite and the button red pencil
  const ink = $derived(
    fixed && view.current === "feynman"
      ? "--color-faint: rgba(56,52,58,.72); --pill: #be4628; --pill-text: #a83a1e;"
      : "",
  );

  // the round trip to GitHub comes back to the page it left
  const signInHref = $derived(
    `${resolve("/auth/github")}?next=${encodeURIComponent(page.url.pathname)}`,
  );
  const pill =
    "inline-flex h-8 items-center gap-2 rounded-full border border-(--pill)/55 bg-(--pill)/8 px-3.5 text-[13px] font-medium tracking-[0.02em] text-(--pill-text) transition-colors hover:bg-(--pill)/16 focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-(--pill)";
</script>

<footer
  class="flex h-16 items-center justify-end gap-3.5 px-5 text-[12px] text-faint transition-colors duration-450 [--pill-text:#ffc496] [--pill:var(--color-accent-soft)] {fixed
    ? 'fixed right-0 bottom-0 z-10'
    : ''}"
  style={ink}
>
  <span>{t("copyright")}</span>
  {#if viewer.me === "guest"}
    <!-- a full page load: the OAuth round trip leaves the app -->
    <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
    <a href={signInHref} data-sveltekit-reload class={pill}>
      <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"
        ><path
          d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
        /></svg
      >
      {t("signIn")}
    </a>
  {:else if viewer.me === "owner"}
    <a href={resolve("/write/[slug]", { slug: "new" })} class={pill}>
      <svg
        width="13"
        height="13"
        viewBox="0 0 13 13"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"><path d="M6.5 1.5v10M1.5 6.5h10" /></svg
      >
      {t("newPost")}
    </a>
  {/if}
</footer>
