<script lang="ts">
  import { resolve } from "$app/paths";
  import Eyebrow from "$lib/components/Eyebrow.svelte";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();

  const error = $derived(form?.error ?? data.error);
  const pill =
    "rounded-full px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors";
</script>

<svelte:head>
  <title>Sign in · yujungin.com</title>
</svelte:head>

<main class="wrap max-w-110 pt-20 pb-25 text-center">
  <Eyebrow tone="accent" tracking="0.12em" mb={20}>Write</Eyebrow>
  <h1 class="font-serif text-[30px] leading-[1.2] font-medium tracking-[-0.02em]">Sign in</h1>

  {#if data.github}
    <!-- A plain link: the GitHub hop is a full-page redirect, not a client-side route. -->
    <a
      href="{resolve('/auth/github')}?next=/write"
      data-sveltekit-reload
      class="{pill} mt-8 inline-flex items-center justify-center gap-2.5 bg-ink text-white hover:bg-body"
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path
          d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
        />
      </svg>
      Sign in with GitHub
    </a>
  {/if}

  {#if error}
    <p role="alert" class="mt-5 text-[14px] text-red-700">{error}</p>
  {/if}

  <details class="mt-8" open={!data.github}>
    <summary class="cursor-pointer font-mono text-[11px] uppercase tracking-[0.08em] text-muted">
      {data.github ? "Use the publishing token instead" : "Paste your publishing token"}
    </summary>
    <form method="post" class="mt-4 flex flex-col gap-3">
      <input
        type="password"
        name="token"
        aria-label="Publishing token"
        autocomplete="current-password"
        required
        class="rounded-full border border-subscribe-border bg-surface px-4 py-2.5 font-mono text-[13px] text-ink focus:border-accent focus:outline-none"
      />
      <button class="{pill} bg-accent text-white">Sign in</button>
    </form>
  </details>
</main>
