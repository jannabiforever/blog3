<script lang="ts">
  import { onMount } from "svelte";

  type Pref = "system" | "light" | "dark";
  const order: Pref[] = ["system", "light", "dark"];
  const labels: Record<Pref, string> = { system: "system", light: "light", dark: "dark" };

  let pref = $state<Pref>("system");

  function apply(p: Pref) {
    const dark =
      p === "dark" || (p === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }

  function cycle() {
    pref = order[(order.indexOf(pref) + 1) % order.length];
    try {
      if (pref === "system") localStorage.removeItem("theme");
      else localStorage.setItem("theme", pref);
    } catch {
      // Storage blocked: the choice still applies for this page view.
    }
    apply(pref);
  }

  onMount(() => {
    try {
      const saved = localStorage.getItem("theme");
      if (saved === "light" || saved === "dark") pref = saved;
    } catch {
      // Storage blocked: stay on system.
    }
    const media = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => pref === "system" && apply("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  });
</script>

<button
  type="button"
  onclick={cycle}
  aria-label="Theme: {labels[pref]}"
  title="Theme: {labels[pref]}"
  class="inline-flex size-9 items-center justify-center rounded-full text-muted transition-colors hover:text-ink"
>
  <svg
    width="17"
    height="17"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    {#if pref === "light"}
      <circle cx="12" cy="12" r="4" />
      <path
        d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
      />
    {:else if pref === "dark"}
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    {:else}
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none" />
    {/if}
  </svg>
</button>
