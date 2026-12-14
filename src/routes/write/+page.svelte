<script lang="ts">
  import { resolve } from "$app/paths";
  import Eyebrow from "$lib/components/Eyebrow.svelte";
  import { dottedDate } from "$lib/utils/date";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const button =
    "rounded-full px-4 py-2 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors";
</script>

<svelte:head>
  <title>Write · yujungin.com</title>
</svelte:head>

<main class="wrap max-w-170 pt-12 pb-25">
  <div class="mb-8 flex items-center justify-between gap-4">
    <h1 class="font-serif text-[30px] leading-[1.2] font-medium tracking-[-0.02em]">Write</h1>
    <div class="flex items-center gap-2">
      <form method="post" action="?/logout">
        <button class="{button} text-muted hover:text-ink">Sign out</button>
      </form>
      <a href={resolve("/write/[slug]", { slug: "new" })} class="{button} bg-accent text-white">
        New post
      </a>
    </div>
  </div>

  <Eyebrow tone="section" tracking="0.16em" mb={6}>Posts written here</Eyebrow>
  {#if data.posts.length === 0}
    <p class="py-6 font-serif text-[17px] text-secondary-2 italic">Nothing yet.</p>
  {:else}
    <ul>
      {#each data.posts as post (post.slug)}
        <li class="border-b border-hair-list">
          <a
            href={resolve("/write/[slug]", { slug: post.slug })}
            class="flex items-baseline justify-between gap-4 py-4 hover:text-accent"
          >
            <span class="font-serif text-[19px]">
              {post.title}
              {#if post.draft}
                <span class="ml-2 font-mono text-[10px] tracking-[0.08em] text-muted uppercase">
                  draft
                </span>
              {/if}
              {#if post.error}
                <span class="ml-2 font-mono text-[10px] tracking-[0.08em] text-red-700 uppercase">
                  invalid
                </span>
              {/if}
            </span>
            <span class="shrink-0 font-mono text-[11px] text-muted">
              {post.date ? dottedDate(post.date) : ""}
            </span>
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</main>
