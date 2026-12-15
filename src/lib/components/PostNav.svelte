<script lang="ts">
  import { resolve } from "$app/paths";
  import { i18n, t } from "$lib/i18n.svelte";

  type Link = { slug: string; title: string; titleEn?: string } | null;
  let { prev, next }: { prev: Link; next: Link } = $props();

  const item =
    "block py-2.5 text-[15px] leading-[1.45] text-ink transition-colors hover:text-accent-soft";
  const small = "mb-1 block text-[12px] tracking-[0.06em] text-muted-3";
</script>

<nav class="mt-24 grid grid-cols-2 gap-4 border-t border-hair pt-7">
  <div>
    {#if prev}
      <a href={resolve("/posts/[slug]", { slug: prev.slug })} class={item}>
        <small class={small}>← {t("prev")}</small>{(i18n.lang === "en" && prev.titleEn) ||
          prev.title}
      </a>
    {/if}
  </div>
  <div class="text-right">
    {#if next}
      <a href={resolve("/posts/[slug]", { slug: next.slug })} class={item}>
        <small class={small}>{t("next")} →</small>{(i18n.lang === "en" && next.titleEn) ||
          next.title}
      </a>
    {/if}
  </div>
</nav>
