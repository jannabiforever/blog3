<script lang="ts">
  import Eyebrow from "$lib/components/Eyebrow.svelte";
  import type { ActionData } from "./$types";

  let { form }: { form: ActionData } = $props();
</script>

<svelte:head>
  <title>Sign in · yujungin.com</title>
</svelte:head>

<main class="wrap max-w-110 pt-20 pb-25 text-center">
  <Eyebrow tone="accent" tracking="0.12em" mb={20}>Write</Eyebrow>
  <h1 class="font-serif text-[30px] leading-[1.2] font-medium tracking-[-0.02em]">Sign in</h1>
  <p class="mt-4 mb-8 font-serif text-[17px] leading-[1.55] text-secondary-2 italic">
    Paste your publishing token.
  </p>

  <form method="post" class="flex flex-col gap-3">
    <input
      type="password"
      name="token"
      aria-label="Publishing token"
      autocomplete="current-password"
      required
      class="rounded-full border border-subscribe-border bg-surface px-4 py-2.5 font-mono text-[13px] text-ink focus:border-accent focus:outline-none"
    />
    <button
      class="rounded-full bg-accent px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.08em] text-white"
    >
      Sign in
    </button>
    {#if form?.error}
      <p role="alert" class="text-[14px] text-red-700">{form.error}</p>
    {/if}
  </form>
</main>
