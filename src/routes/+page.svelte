<script lang="ts">
  import { categoriesOf } from "$lib/universes";
  import { page } from "$app/state";
  import { resolve } from "$app/paths";
  import { site } from "$lib/config";
  import Corner from "$lib/components/Corner.svelte";
  import Penrose from "$lib/components/Penrose.svelte";
  import { t } from "$lib/i18n.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const select = $derived(page.url.searchParams.get("p"));
</script>

<svelte:head>
  <title>{site.title}</title>
  <meta name="description" content={site.description} />
</svelte:head>

<h1 class="sr-only">{site.title}</h1>

<main
  class="fixed inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(26,19,32,.55)_0%,rgba(5,4,7,0)_55%)]"
>
  <Penrose posts={data.posts} {select} />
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
