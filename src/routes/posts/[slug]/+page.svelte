<script lang="ts">
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import Figure from "$lib/components/Figure.svelte";
  import MiniDiagram from "$lib/components/MiniDiagram.svelte";
  import PostNav from "$lib/components/PostNav.svelte";
  import Prose from "$lib/components/Prose.svelte";
  import Reactions from "$lib/components/Reactions.svelte";
  import ReadBackdrop from "$lib/components/ReadBackdrop.svelte";
  import { i18n } from "$lib/i18n.svelte";
  import { UNIVERSES } from "$lib/universes";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const Content = $derived(data.content);
  const meta = $derived(data.meta);
  const index = $derived(UNIVERSES.findIndex((u) => u.key === data.universe));
  const universeName = $derived(UNIVERSES[index][i18n.lang]);

  function onKey(e: KeyboardEvent) {
    const el = e.target as HTMLElement | null;
    if (e.key !== "Escape" || el?.closest("input, textarea")) return;
    e.preventDefault();
    // eslint-disable-next-line svelte/no-navigation-without-resolve
    goto(`${resolve("/")}?p=${encodeURIComponent(meta.slug)}`);
  }
</script>

<svelte:window onkeydown={onKey} />

<svelte:head>
  <title>{meta.title} · yujungin.com</title>
  <meta name="description" content={meta.excerpt} />
</svelte:head>

<ReadBackdrop />
<MiniDiagram siblings={data.siblings} slug={meta.slug} universe={index + 1} />

<main class="relative mx-auto max-w-170 px-7 pt-[22vh] pb-[12vh]">
  {#key meta.slug}
    <article class="animate-surface">
      <h1
        class="mb-3.5 text-[clamp(28px,4.2vw,40px)] leading-[1.25] font-[650] tracking-[-0.015em] text-balance text-ink"
      >
        {meta.title}
      </h1>
      <p class="mb-14 text-[14px] tracking-[0.02em] text-muted">
        {universeName} · {meta.date.replaceAll("-", ".")} · {meta.readTime}
      </p>

      {#if meta.coverImage}
        <Figure
          ratio="16/9"
          src={meta.coverImage}
          alt={meta.title}
          caption={meta.coverCaption ?? ""}
          mb={36}
        />
      {/if}

      <Prose>
        {#if Content}
          <Content />
        {:else if data.html}
          <!-- eslint-disable-next-line svelte/no-at-html-tags -->
          {@html data.html}
        {/if}
      </Prose>
    </article>
  {/key}

  <Reactions slug={meta.slug} />

  <PostNav prev={data.prev} next={data.next} />
</main>
