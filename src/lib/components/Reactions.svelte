<script lang="ts">
  import { page } from "$app/state";
  import { resolve } from "$app/paths";
  import { t } from "$lib/i18n.svelte";

  let { slug }: { slug: string } = $props();

  type Summary = {
    counts: Record<string, number>;
    mine: string[];
    user: { login: string } | null;
    enabled: boolean;
  };

  const PENDING = "pending-reaction";

  let data = $state<Summary | null>(null);
  let busy = $state(false);
  // Signed out, the GitHub button sits under the pills; a pill pressed first is remembered
  // and applied after the round trip to GitHub.
  let gate = $state<string | null>(null);

  const here = $derived(page.url.pathname);
  const signInHref = $derived(`${resolve("/auth/github")}?next=${encodeURIComponent(here)}`);

  async function load() {
    const res = await fetch(resolve("/api/reactions/[slug]", { slug }));
    data = res.ok ? await res.json() : null;
    // back from GitHub: apply the reaction that sent them there
    let pending: string | null = null;
    try {
      pending = sessionStorage.getItem(PENDING);
      sessionStorage.removeItem(PENDING);
    } catch {
      /* storage blocked */
    }
    const [forSlug, emoji] = pending?.split(" ") ?? [];
    if (data?.user && forSlug === slug && emoji && !data.mine.includes(emoji)) await toggle(emoji);
  }

  $effect(() => {
    gate = null;
    load();
  });

  function remember() {
    try {
      if (gate) sessionStorage.setItem(PENDING, `${slug} ${gate}`);
    } catch {
      /* storage blocked */
    }
  }

  async function toggle(emoji: string) {
    if (!data || busy) return;
    if (!data.user) {
      gate = emoji;
      return;
    }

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
  <section aria-label="Reactions" class="mt-22">
    <div class="flex flex-wrap gap-2">
      {#each Object.entries(data.counts) as [emoji, count] (emoji)}
        {@const mine = data.mine.includes(emoji)}
        <button
          type="button"
          onclick={() => toggle(emoji)}
          aria-pressed={mine}
          aria-label="{emoji} {count}"
          class="inline-flex h-8.5 items-center gap-1.5 rounded-full border px-3.25 text-[15px] text-body transition-[border-color,background-color,box-shadow] duration-200 focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-accent-soft {mine
            ? 'border-accent/70 bg-accent/9 shadow-[0_0_18px_rgba(255,154,77,.25)]'
            : 'border-subscribe-border bg-surface hover:border-accent-soft/45'}"
        >
          <span>{emoji}</span>
          <span class="text-[13px] tabular-nums {mine ? 'text-accent-soft' : 'text-muted'}"
            >{count}</span
          >
        </button>
      {/each}
    </div>

    <div class="mt-3 min-h-[1em] text-[13px] text-muted-3">
      {#if data.user}
        {t("reactingAs")} · @{data.user.login} ·
        <form method="post" action={resolve("/auth/logout")} class="inline">
          <input type="hidden" name="next" value={here} />
          <button class="underline underline-offset-2 hover:text-ink">{t("signOut")}</button>
        </form>
      {:else}
        <!-- eslint-disable svelte/no-navigation-without-resolve -->
        <span class="text-[14px] text-muted"
          ><a
            href={signInHref}
            onclick={remember}
            data-sveltekit-reload
            class="text-ink underline decoration-ink/40 underline-offset-4 hover:decoration-ink"
            >{t("gateLink")}</a
          >{t("gateRest")}</span
        >
        <!-- eslint-enable svelte/no-navigation-without-resolve -->
      {/if}
    </div>
  </section>
{/if}
