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
  // Signed out, the pills still look alive; pressing one opens this gate right there, so the
  // ask for GitHub arrives at the moment someone wants to react.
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
  <section aria-labelledby="react-heading" class="mt-22">
    <h2 id="react-heading" class="mb-3.5 text-[13px] font-medium tracking-[0.08em] text-muted-2">
      {t("reactHeading")}
    </h2>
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

    <div
      class="grid transition-[grid-template-rows,opacity] duration-400 ease-out {gate
        ? 'grid-rows-[1fr] opacity-100'
        : 'grid-rows-[0fr] opacity-0'}"
      aria-hidden={!gate}
    >
      <div class="overflow-hidden">
        <div class="mt-3.5 flex flex-wrap items-center gap-3.5 text-[14px] text-muted">
          <span>{t("gate")}</span>
          <!-- eslint-disable svelte/no-navigation-without-resolve -->
          <a
            href={signInHref}
            onclick={remember}
            data-sveltekit-reload
            tabindex={gate ? 0 : -1}
            class="inline-flex h-8.5 items-center gap-2 rounded-lg bg-ink px-3.5 text-[14px] font-semibold text-bg hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-soft"
          >
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="currentColor"
              ><path
                d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
              /></svg
            >
            {t("continueGithub")}
          </a>
          <!-- eslint-enable svelte/no-navigation-without-resolve -->
        </div>
      </div>
    </div>

    <div class="mt-3 min-h-[1em] text-[13px] text-muted-3">
      {#if data.user}
        {t("reactingAs")} · @{data.user.login} ·
        <form method="post" action={resolve("/auth/logout")} class="inline">
          <input type="hidden" name="next" value={here} />
          <button class="underline underline-offset-2 hover:text-ink">{t("signOut")}</button>
        </form>
      {:else if !gate}
        {t("signInHint")}
      {/if}
    </div>
  </section>
{/if}
