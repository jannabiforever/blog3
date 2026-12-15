<script lang="ts">
  import "../app.css";
  import "katex/dist/katex.min.css";
  import type { Snippet } from "svelte";
  import Sky from "$lib/components/Sky.svelte";
  import { initLang } from "$lib/i18n.svelte";

  let { children }: { children: Snippet } = $props();

  $effect(() => initLang());
</script>

<Sky />
{@render children()}
