<script lang="ts">
  import { untrack } from "svelte";
  import { categoriesOf } from "$lib/universes";
  import { page } from "$app/state";
  import { resolve } from "$app/paths";
  import { site } from "$lib/config";
  import Corner from "$lib/components/Corner.svelte";
  import Penrose from "$lib/components/Penrose.svelte";
  import Feynman from "$lib/components/Feynman.svelte";
  import Hawking from "$lib/components/Hawking.svelte";
  import { goto, replaceState } from "$app/navigation";
  import { t } from "$lib/i18n.svelte";
  import { initView, view, type View } from "$lib/view.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const select = $derived(page.url.searchParams.get("p"));

  // The view picked in this browser is only known after hydration, so nothing is drawn before.
  // Switching keeps the old view up while it fades, under the new one being drawn.
  const FADE = 450;
  let shown = $state<View[]>([]);
  let leaving = $state<View | null>(null);

  $effect(() => initView());

  $effect(() => {
    if (!view.ready) return;
    const next = view.current;
    const now = untrack(() => shown);
    if (now.length === 1 && now[0] === next) return;
    if (!now.length) {
      shown = [next];
      return;
    }
    const old = now.find((v) => v !== next) ?? null;
    shown = old ? [old, next] : [next];
    leaving = old;
    const id = setTimeout(() => {
      shown = [next];
      leaving = null;
    }, FADE);
    return () => clearTimeout(id);
  });

  function open(slug: string) {
    // eslint-disable-next-line svelte/no-navigation-without-resolve
    replaceState(`${resolve("/")}?p=${encodeURIComponent(slug)}`, {});
    goto(resolve("/posts/[slug]", { slug }));
  }
</script>

<svelte:head>
  <title>{site.title}</title>
  <meta name="description" content={site.description} />
</svelte:head>

<h1 class="sr-only">{site.title}</h1>

<main
  class="fixed inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(26,19,32,.55)_0%,rgba(5,4,7,0)_55%)]"
>
  {#each shown as v (v)}
    <div
      class="absolute inset-0 transition-opacity duration-450 ease-out {leaving === v
        ? 'pointer-events-none opacity-0'
        : 'opacity-100'}"
    >
      {#if v === "penrose"}
        <Penrose posts={data.posts} {select} />
      {:else if v === "feynman"}
        <Feynman posts={data.posts} math={data.math} {select} onOpen={open} />
      {:else}
        <Hawking posts={data.posts} {select} onOpen={open} />
      {/if}
    </div>
  {/each}
</main>

<Corner />

<!-- The same posts as plain links, for screen readers, search engines and no-JS readers. -->
<nav aria-label={t("allPosts")} class="sr-only">
  <ul>
    {#each data.posts as post (post.slug)}
      <li>
        <a href={resolve("/posts/[slug]", { slug: post.slug })}>{post.title}</a>
        <span>{categoriesOf(post.category).join(", ")} · {post.date}</span>
      </li>
    {/each}
  </ul>
</nav>
