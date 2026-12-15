<script lang="ts">
  import { page } from "$app/state";
  import { resolve } from "$app/paths";

  /**
   * Emoji reactions under a post. Loaded in the browser after the page, so
   * the post itself can stay CDN-cached. Reacting needs GitHub sign-in; one
   * of each emoji per person, and clicking again takes it back.
   */
  let { slug }: { slug: string } = $props();

  type Summary = {
    counts: Record<string, number>;
    mine: string[];
    user: { login: string } | null;
    enabled: boolean;
  };

  let data = $state<Summary | null>(null);
  let busy = $state(false);

  const here = $derived(page.url.pathname);
  const signInHref = $derived(`${resolve("/auth/github")}?next=${encodeURIComponent(here)}`);

  async function load() {
    const res = await fetch(resolve("/api/reactions/[slug]", { slug }));
    data = res.ok ? await res.json() : null;
  }

  $effect(() => {
    void slug; // reload when navigating between posts
    load();
  });

  async function toggle(emoji: string) {
    if (!data || busy) return;
    if (!data.user) {
      window.location.href = signInHref;
      return;
    }

    // Optimistic update; the server's answer replaces it.
    const had = data.mine.includes(emoji);
    data.counts[emoji] += had ? -1 : 1;
    data.mine = had ? data.mine.filter((e) => e !== emoji) : [...data.mine, emoji];

    busy = true;
    const body = new FormData();
    body.set("emoji", emoji);
    try {
      const res = await fetch(resolve("/api/reactions/[slug]", { slug }), { method: "POST", body });
      if (res.ok) {
        const next = await res.json();
        data = { ...data, counts: next.counts, mine: next.mine };
      } else {
        await load();
      }
    } finally {
      busy = false;
    }
  }
</script>

{#if data?.enabled}
  <section aria-label="Reactions" class="border-t border-hair pt-6 pb-2">
    <div class="flex flex-wrap items-center gap-2">
      {#each Object.entries(data.counts) as [emoji, count] (emoji)}
        {@const mine = data.mine.includes(emoji)}
        <button
          type="button"
          onclick={() => toggle(emoji)}
          aria-pressed={mine}
          aria-label="{emoji} {count}"
          title={data.user
            ? mine
              ? "Remove your reaction"
              : "React"
            : "Sign in with GitHub to react"}
          class="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[15px] transition-colors {mine
            ? 'border-accent bg-avatar-bg'
            : 'border-subscribe-border bg-surface hover:border-rule'}"
        >
          <span>{emoji}</span>
          {#if count > 0}
            <span class="font-mono text-[12px] text-secondary">{count}</span>
          {/if}
        </button>
      {/each}
    </div>
    <div class="mt-3 font-mono text-[11px] tracking-[0.04em] text-muted">
      {#if data.user}
        Reacting as @{data.user.login} ·
        <form method="post" action={resolve("/auth/logout")} class="inline">
          <input type="hidden" name="next" value={here} />
          <button class="underline hover:text-ink">sign out</button>
        </form>
      {:else}
        <!-- signInHref is resolve("/auth/github") plus a query string. -->
        <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
        <a href={signInHref} data-sveltekit-reload class="underline hover:text-ink">
          Sign in with GitHub</a
        > to react.
      {/if}
    </div>
  </section>
{/if}
