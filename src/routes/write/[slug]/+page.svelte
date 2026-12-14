<script lang="ts">
  import { enhance } from "$app/forms";
  import { page } from "$app/state";
  import { resolve } from "$app/paths";
  import Prose from "$lib/components/Prose.svelte";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();

  // Seeded once from the server (or from a failed save's echo); the inputs own it after that.
  // svelte-ignore state_referenced_locally
  let fields = $state({ ...(form?.fields ?? data.fields) });
  // svelte-ignore state_referenced_locally
  let slugTouched = $state(!data.isNew || fields.slug !== "");
  let dirty = $state(false);
  let saving = $state(false);
  let confirmingDelete = $state(false);

  let tab = $state<"write" | "preview">("write");
  let previewHtml = $state("");
  let previewError = $state("");

  const saved = $derived(page.url.searchParams.has("saved") && !dirty && !form?.error);

  /** "Hello, World!" → "hello-world". Non-Latin titles give "", so type the slug yourself. */
  function slugify(text: string): string {
    return text
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 100);
  }

  // Read the input itself: this can run before `bind:value` has updated `fields.title`.
  function onTitleInput(event: Event & { currentTarget: HTMLInputElement }) {
    if (data.isNew && !slugTouched) fields.slug = slugify(event.currentTarget.value);
  }

  async function showPreview() {
    tab = "preview";
    previewError = "";
    const body = new FormData();
    body.set("body", fields.body);
    try {
      const res = await fetch(resolve("/write/preview"), { method: "POST", body });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      previewHtml = (await res.json()).html;
    } catch (e) {
      previewError = `Preview failed: ${e instanceof Error ? e.message : e}`;
    }
  }

  function warnIfDirty(event: BeforeUnloadEvent) {
    if (dirty && !saving) event.preventDefault();
  }

  const label = "mb-1.5 block font-mono text-[10px] uppercase tracking-[0.1em] text-muted";
  const input =
    "w-full rounded-md border border-subscribe-border bg-surface px-3 py-2 text-[15px] text-ink focus:border-accent focus:outline-none";
  const button =
    "rounded-full px-4 py-2 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors disabled:opacity-60";
  const tabClass = (active: boolean) =>
    `px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] ${active ? "text-ink border-b-2 border-accent" : "text-muted"}`;
</script>

<svelte:window onbeforeunload={warnIfDirty} />

<svelte:head>
  <title>{data.isNew ? "New post" : `Edit: ${data.fields.title}`} · yujungin.com</title>
</svelte:head>

<main class="wrap max-w-200 pt-10 pb-25">
  <div class="mb-6 flex items-center justify-between gap-4">
    <a
      href={resolve("/write")}
      class="font-mono text-[11px] uppercase tracking-[0.06em] text-accent"
    >
      &larr; All posts
    </a>
    {#if !data.isNew}
      <a
        href={resolve("/posts/[slug]", { slug: data.fields.slug })}
        target="_blank"
        rel="noopener"
        class="font-mono text-[11px] uppercase tracking-[0.06em] text-muted hover:text-ink"
      >
        View live &nearr;
      </a>
    {/if}
  </div>

  <form
    method="post"
    action="?/save"
    oninput={() => (dirty = true)}
    use:enhance={() => {
      saving = true;
      return async ({ update }) => {
        await update({ reset: false });
        saving = false;
        dirty = false;
      };
    }}
  >
    <input
      name="title"
      bind:value={fields.title}
      oninput={onTitleInput}
      placeholder="Title"
      aria-label="Title"
      required
      class="w-full border-0 bg-transparent font-serif text-[32px] leading-[1.2] font-medium tracking-[-0.02em] text-ink placeholder:text-faint-3 focus:outline-none"
    />
    <textarea
      name="excerpt"
      bind:value={fields.excerpt}
      placeholder="One or two sentences for listings, the post dek, and RSS"
      aria-label="Excerpt"
      required
      rows="2"
      class="mt-2 w-full resize-y border-0 bg-transparent font-serif text-[17px] leading-[1.55] text-secondary-2 italic placeholder:text-faint-3 focus:outline-none"
    ></textarea>

    <div class="mt-4 grid grid-cols-3 gap-4 max-[720px]:grid-cols-1">
      <label>
        <span class={label}>Slug {data.isNew ? "" : "(fixed)"}</span>
        <input
          name="slug"
          bind:value={fields.slug}
          oninput={() => (slugTouched = true)}
          readonly={!data.isNew}
          required
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          placeholder="my-post"
          class="{input} font-mono text-[13px] read-only:text-muted"
        />
      </label>
      <label>
        <span class={label}>Date</span>
        <input type="date" name="date" bind:value={fields.date} required class={input} />
      </label>
      <label>
        <span class={label}>Category</span>
        <input name="category" bind:value={fields.category} required class={input} />
      </label>
    </div>

    <details class="mt-4">
      <summary class="cursor-pointer font-mono text-[11px] uppercase tracking-[0.08em] text-muted">
        More options
      </summary>
      <div class="mt-3 grid grid-cols-3 gap-4 max-[720px]:grid-cols-1">
        <label>
          <span class={label}>Cover image path</span>
          <input
            name="coverImage"
            bind:value={fields.coverImage}
            placeholder="/covers/slug.webp"
            class={input}
          />
        </label>
        <label>
          <span class={label}>Cover caption</span>
          <input name="coverCaption" bind:value={fields.coverCaption} class={input} />
        </label>
        <label>
          <span class={label}>Read time override</span>
          <input name="readTime" bind:value={fields.readTime} placeholder="auto" class={input} />
        </label>
        <label class="flex items-center gap-2 text-[14px]">
          <input type="checkbox" name="featured" bind:checked={fields.featured} /> Featured
        </label>
      </div>
    </details>

    <div class="mt-6 flex gap-1 border-b border-hair">
      <button type="button" class={tabClass(tab === "write")} onclick={() => (tab = "write")}>
        Write
      </button>
      <button type="button" class={tabClass(tab === "preview")} onclick={showPreview}>
        Preview
      </button>
    </div>

    <textarea
      name="body"
      bind:value={fields.body}
      aria-label="Body (Markdown)"
      placeholder="Write in Markdown. Code fences, $math$ and $$display math$$ work as in the repo."
      class="mt-4 min-h-[60vh] w-full resize-y rounded-md border border-subscribe-border bg-surface p-4 font-mono text-[14px] leading-[1.6] text-ink focus:border-accent focus:outline-none"
      class:hidden={tab !== "write"}></textarea>

    {#if tab === "preview"}
      <div class="mt-6 min-h-[60vh]">
        {#if previewError}
          <p role="alert" class="text-[14px] text-red-700">{previewError}</p>
        {:else}
          <Prose>
            <!-- Rendered server-side from the owner's own Markdown. -->
            <!-- eslint-disable-next-line svelte/no-at-html-tags -->
            {@html previewHtml}
          </Prose>
        {/if}
      </div>
    {/if}

    <div
      class="sticky bottom-0 mt-6 flex flex-wrap items-center gap-3 border-t border-hair bg-bg/90 py-4 backdrop-blur"
    >
      <label class="flex items-center gap-2 text-[14px]">
        <input type="checkbox" name="draft" bind:checked={fields.draft} /> Draft (hidden from the site)
      </label>
      <span class="flex-1"></span>
      {#if form?.error}
        <p role="alert" class="w-full text-[14px] whitespace-pre-wrap text-red-700">
          {form.error}
        </p>
      {:else if saved}
        <span class="text-[14px] text-muted">Saved.</span>
      {/if}
      <button class="{button} bg-accent text-white" disabled={saving}>
        {saving ? "Saving…" : data.isNew ? "Publish" : "Update"}
      </button>
    </div>
  </form>

  {#if !data.isNew}
    <form method="post" action="?/delete" class="mt-10 border-t border-hair pt-6">
      {#if confirmingDelete}
        <span class="mr-3 text-[14px]">Delete “{data.fields.title}” for good?</span>
        <button class="{button} bg-red-700 text-white">Yes, delete</button>
        <button
          type="button"
          class="{button} text-muted"
          onclick={() => (confirmingDelete = false)}
        >
          Cancel
        </button>
      {:else}
        <button
          type="button"
          class="{button} text-red-700"
          onclick={() => (confirmingDelete = true)}
        >
          Delete post
        </button>
      {/if}
    </form>
  {/if}
</main>
