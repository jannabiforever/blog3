<script lang="ts">
  import type { Snippet } from "svelte";

  let { children }: { children: Snippet } = $props();

  let container: HTMLDivElement;

  async function copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* permission denied or transient failure — nothing more to do */
    }
  }

  $effect(() => {
    if (!container) return;
    container.dataset.enhanced = "";

    let timer: ReturnType<typeof setTimeout>;
    let copied: HTMLButtonElement | null = null;
    function reset() {
      if (!copied) return;
      delete copied.dataset.copied;
      copied.setAttribute("aria-label", "Copy code");
      copied = null;
    }

    async function onClick(event: MouseEvent) {
      const btn = (event.target as Element).closest(".code-copy");
      if (!(btn instanceof HTMLButtonElement)) return;
      const code = btn.closest(".code-block")?.querySelector("code");
      await copy(code?.textContent ?? "");
      clearTimeout(timer);
      reset();
      btn.dataset.copied = "true";
      btn.setAttribute("aria-label", "Copied");
      copied = btn;
      timer = setTimeout(reset, 2000);
    }

    container.addEventListener("click", onClick);
    return () => {
      container.removeEventListener("click", onClick);
      clearTimeout(timer);
    };
  });
</script>

<div class="prose" bind:this={container}>
  {@render children()}
</div>
