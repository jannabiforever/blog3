<script lang="ts">
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import Figure from "$lib/components/Figure.svelte";
  import MiniDiagram from "$lib/components/MiniDiagram.svelte";
  import PostNav from "$lib/components/PostNav.svelte";
  import Prose from "$lib/components/Prose.svelte";
  import Reactions from "$lib/components/Reactions.svelte";
  import ReadBackdrop from "$lib/components/ReadBackdrop.svelte";
  import { i18n, t } from "$lib/i18n.svelte";
  import { UNIVERSES, universesOf } from "$lib/universes";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const meta = $derived(data.meta);
  // English readers get the English version when there is one, the Korean one otherwise
  const en = $derived(i18n.lang === "en" && Boolean(meta.en));
  const Content = $derived(en ? data.contentEn : data.content);
  const html = $derived(en ? data.htmlEn : data.html);
  const title = $derived(en ? meta.en!.title : meta.title);
  const readTime = $derived(en ? meta.en!.readTime : meta.readTime);
  const koreanOnly = $derived(i18n.lang === "en" && !meta.en);
  const index = $derived(UNIVERSES.findIndex((u) => u.key === data.universe));
  // every tag's universe, home first
  const universeNames = $derived(
    universesOf(meta.category)
      .map((u) => u[i18n.lang])
      .join(", "),
  );

  // the page is CDN-cached for everyone, so the owner's edit link is turned on here
  let owner = $state(false);
  $effect(() => {
    fetch(resolve("/api/me"))
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => (owner = Boolean(me?.owner)))
      .catch(() => {});
  });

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
  <title>{title} · yujungin.com</title>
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
        {title}
      </h1>
      <p class="mb-14 text-[14px] tracking-[0.02em] text-muted">
        {universeNames} · {meta.date.replaceAll("-", ".")} · {readTime}{koreanOnly
          ? ` · ${t("koreanOnly")}`
          : ""}
        {#if owner && meta.source === "runtime"}
          ·
          <a
            href={resolve("/write/[slug]", { slug: meta.slug })}
            class="underline decoration-muted/40 underline-offset-4 hover:text-ink">{t("edit")}</a
          >
        {/if}
      </p>

      {#if meta.coverImage}
        <Figure
          ratio="16/9"
          src={meta.coverImage}
          alt={title}
          caption={meta.coverCaption ?? ""}
          mb={36}
        />
      {/if}

      <Prose>
        {#if Content}
          <Content />
        {:else if html}
          <!-- eslint-disable-next-line svelte/no-at-html-tags -->
          {@html html}
        {/if}
      </Prose>
    </article>
  {/key}

  <Reactions slug={meta.slug} />

  <PostNav prev={data.prev} next={data.next} />
</main>
