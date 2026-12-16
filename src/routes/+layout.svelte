<script lang="ts">
  import "../app.css";
  import "katex/dist/katex.min.css";
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import Colophon from "$lib/components/Colophon.svelte";
  import Sky from "$lib/components/Sky.svelte";
  import { initLang } from "$lib/i18n.svelte";

  let { children }: { children: Snippet } = $props();

  $effect(() => initLang());

  const home = $derived(page.url.pathname === "/");
  // the editor keeps its own bar along the bottom
  const editor = $derived(page.url.pathname.startsWith("/write"));
</script>

<Sky />
{#if home}
  {@render children()}
  <Colophon fixed />
{:else if editor}
  {@render children()}
{:else}
  <!-- a short page still puts the colophon at the bottom of the screen (it is 4rem tall) -->
  <div class="min-h-[calc(100dvh-4rem)]">
    {@render children()}
  </div>
  <Colophon />
{/if}
