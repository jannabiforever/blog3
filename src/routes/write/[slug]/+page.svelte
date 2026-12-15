<script lang="ts">
  import { enhance } from "$app/forms";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { resolve } from "$app/paths";
  import Prose from "$lib/components/Prose.svelte";
  import { i18n, t } from "$lib/i18n.svelte";
  import { UNIVERSES, universesOf } from "$lib/universes";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();

  // svelte-ignore state_referenced_locally
  let fields = $state({ ...(form?.fields ?? data.fields) });
  if (!fields.category) fields.category = UNIVERSES[0].ko;
  // svelte-ignore state_referenced_locally
  let slugTouched = $state(!data.isNew || fields.slug !== "");
  let dirty = $state(false);
  let saving = $state(false);
  let confirmingDelete = $state(false);
  let dropping = $state(false);
  let note = $state("");

  let tab = $state<"write" | "preview">("write");
  // which version is being written; both are sent with every save
  let ed = $state<"ko" | "en">("ko");
  const bkey = $derived(ed === "en" ? "bodyEn" : "body");
  let previewHtml = $state("");

  let formEl: HTMLFormElement;
  let bodyKo: HTMLTextAreaElement;
  let bodyEnEl: HTMLTextAreaElement;
  let title: HTMLInputElement;
  let titleEnEl: HTMLInputElement;
  const body = () => (ed === "en" ? bodyEnEl : bodyKo);

  const saved = $derived(page.url.searchParams.has("saved") && !dirty && !form?.error);
  const chosen = $derived(universesOf(fields.category.split(",")).map((u) => u.key));
  // toggles a universe tag; a post keeps at least one
  function toggle(u: (typeof UNIVERSES)[number]) {
    const on = chosen.includes(u.key);
    if (on && chosen.length === 1) return;
    const next = on ? chosen.filter((k) => k !== u.key) : [...chosen, u.key];
    fields.category = next.map((k) => UNIVERSES.find((x) => x.key === k)!.ko).join(", ");
    dirty = true;
  }
  const info = $derived.by(() => {
    const text = fields[bkey];
    const chars = text.replace(/\s/g, "").length;
    const min = Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 200));
    return `${chars.toLocaleString()}${t("wChars")} · ${t("wAbout")}${min}${t("wMin")}`;
  });

  function slugify(text: string): string {
    return text
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 100);
  }

  function onTitleInput() {
    if (data.isNew && !slugTouched) fields.slug = slugify(fields.title);
  }

  function grow() {
    const el = body();
    if (!el) return;
    // Collapsing to "auto" to measure briefly shortens the page, and the browser clamps the
    // scroll to the top. Hold the page's height while measuring so the view stays put.
    const page = document.documentElement;
    page.style.minHeight = `${page.scrollHeight}px`;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
    page.style.minHeight = "";
  }
  $effect(() => {
    void fields.body;
    void fields.bodyEn;
    void tab;
    void ed;
    grow();
  });

  function setEd(next: "ko" | "en") {
    ed = next;
    requestAnimationFrame(() => (next === "en" ? titleEnEl : title)?.focus());
    if (tab === "preview") setTab("preview");
  }
  $effect(() => {
    if (data.isNew) title.focus();
  });

  async function setTab(next: "write" | "preview") {
    tab = next;
    if (next === "write") {
      requestAnimationFrame(() => body()?.focus());
      return;
    }
    const fd = new FormData();
    fd.set("body", fields[bkey]);
    try {
      const res = await fetch(resolve("/write/preview"), { method: "POST", body: fd });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      previewHtml = (await res.json()).html;
    } catch (e) {
      note = `Preview failed: ${e instanceof Error ? e.message : e}`;
    }
  }

  // GitHub-style images: a placeholder goes in at the caret and is replaced by the uploaded URL.
  function insertAtCaret(text: string): void {
    const el = body();
    const key = bkey;
    const a = el.selectionStart;
    const b = el.selectionEnd;
    const pre = fields[key].slice(0, a);
    const gap = pre && !pre.endsWith("\n") ? "\n" : "";
    fields[key] = `${pre}${gap}${text}\n${fields[key].slice(b)}`;
    const caret = a + gap.length + text.length + 1;
    requestAnimationFrame(() => el.setSelectionRange(caret, caret));
    dirty = true;
  }

  // the placeholder may have moved to either version by the time the upload lands
  const swap = (from: string, to: string) => {
    fields.body = fields.body.replace(from, to);
    fields.bodyEn = fields.bodyEn.replace(from, to);
  };

  function addImages(files: FileList | File[] | undefined | null): boolean {
    const images = [...(files ?? [])].filter((f) => f.type.startsWith("image/"));
    for (const file of images) {
      const name = (file.name || "image").replace(/\.[^.]+$/, "").replace(/[[\]]/g, "");
      const tag = `![${t("wUploading")} ${name}…]()`;
      insertAtCaret(tag);
      const fd = new FormData();
      fd.set("file", file);
      fetch(resolve("/write/images"), { method: "POST", body: fd })
        .then(async (res) => {
          if (!res.ok) throw new Error(await res.text());
          const { url } = await res.json();
          swap(tag, `![${name}](${url})`);
        })
        .catch(() => {
          swap(tag, "");
          note = `${name}: ${t("wUploadFailed")}`;
        });
    }
    return images.length > 0;
  }

  function onPaste(e: ClipboardEvent) {
    if (addImages(e.clipboardData?.files)) e.preventDefault();
  }
  function onDragOver(e: DragEvent) {
    if ([...(e.dataTransfer?.items ?? [])].some((i) => i.type.startsWith("image/"))) {
      e.preventDefault();
      dropping = true;
    }
  }
  function onDrop(e: DragEvent) {
    dropping = false;
    if (addImages(e.dataTransfer?.files)) e.preventDefault();
  }

  function onKey(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      formEl.requestSubmit();
    } else if (e.key === "Escape" && !confirmingDelete) {
      e.preventDefault();
      goto(resolve("/"));
    }
  }

  function warnIfDirty(event: BeforeUnloadEvent) {
    if (dirty && !saving) event.preventDefault();
  }

  const chip =
    "rounded-full border px-2.75 py-1.25 text-[13px] transition-colors focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-accent-soft";
  const titleClass =
    "w-full bg-transparent text-[clamp(28px,4.2vw,40px)] leading-[1.25] font-[650] tracking-[-0.015em] text-ink caret-accent-soft outline-none placeholder:text-faint-3";
  const bodyClass =
    "block min-h-[40vh] w-full resize-none overflow-hidden bg-transparent text-[17px] leading-[1.85] whitespace-pre-wrap text-body caret-accent-soft outline-none placeholder:text-faint-3";
  const dropClass = "rounded outline-1 outline-offset-8 outline-accent-soft/50 outline-dashed";
  const tabClass = (active: boolean) =>
    `-mb-px border-b px-2.5 pt-2.5 pb-3 text-[13px] font-medium tracking-[0.04em] transition-colors ${active ? "border-accent-soft text-accent-soft" : "border-transparent text-faint hover:text-ink"}`;
</script>

<svelte:window onbeforeunload={warnIfDirty} onkeydown={onKey} />

<svelte:head>
  <title>{data.isNew ? t("wNew") : data.fields.title} · yujungin.com</title>
</svelte:head>

<div class="fixed inset-0 -z-[5] bg-bg"></div>

<a
  href={resolve("/")}
  class="fixed top-4 right-5 z-10 p-2 text-[13px] tracking-[0.06em] text-muted-3 hover:text-ink"
>
  {t("wClose")}
</a>

<form
  bind:this={formEl}
  method="post"
  action="?/save"
  oninput={() => (dirty = true)}
  use:enhance={() => {
    saving = true;
    note = "";
    return async ({ update }) => {
      await update({ reset: false });
      saving = false;
      dirty = false;
    };
  }}
  class="mx-auto max-w-170 px-7 pt-[18vh] pb-40"
>
  <div
    role="group"
    aria-label={t("language")}
    class="mb-3 flex items-center gap-2 text-[12px] font-medium tracking-[0.08em]"
  >
    {#each ["ko", "en"] as const as l, i (l)}
      {#if i > 0}<span aria-hidden="true" class="text-faint-3">/</span>{/if}
      <button
        type="button"
        aria-pressed={ed === l}
        onclick={() => setEd(l)}
        class="transition-colors {ed === l ? 'text-accent-soft' : 'text-faint hover:text-ink'}"
      >
        {l === "ko" ? t("wKo") : t("wEn")}
      </button>
    {/each}
    {#if ed === "en" && !fields.titleEn && !fields.bodyEn}
      <span class="ml-2 tracking-normal text-faint-3">{t("wEnHint")}</span>
    {:else if ed === "en" && data.machineEn}
      <span class="ml-2 tracking-normal text-faint-3">{t("wEnMachine")}</span>
    {/if}
  </div>

  <input
    bind:this={title}
    name="title"
    bind:value={fields.title}
    oninput={onTitleInput}
    onkeydown={(e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        bodyKo.focus();
      }
    }}
    placeholder={t("wTitle")}
    aria-label={t("wTitle")}
    autocomplete="off"
    class:hidden={ed !== "ko"}
    class={titleClass}
  />
  <input
    bind:this={titleEnEl}
    name="titleEn"
    lang="en"
    bind:value={fields.titleEn}
    onkeydown={(e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        bodyEnEl.focus();
      }
    }}
    placeholder="Title"
    aria-label="English title"
    autocomplete="off"
    class:hidden={ed !== "en"}
    class={titleClass}
  />

  <div class="mt-4 mb-7 flex flex-wrap items-center gap-1.5 text-[14px] text-muted">
    {#each UNIVERSES as u (u.key)}
      <button
        type="button"
        aria-pressed={chosen.includes(u.key)}
        onclick={() => toggle(u)}
        class="{chip} {chosen.includes(u.key)
          ? 'border-accent/70 bg-accent/8 text-accent-soft'
          : 'border-subscribe-border text-secondary-3 hover:border-accent-soft/45'}"
      >
        {u[i18n.lang]}
      </button>
    {/each}
    <span class="ml-2.5 tabular-nums">{fields.date.replaceAll("-", ".")}</span>
    <label class="ml-auto flex items-center gap-1.5 text-[12px] text-faint">
      <span>{t("wSlug")} /posts/</span>
      <input
        name="slug"
        bind:value={fields.slug}
        oninput={() => (slugTouched = true)}
        readonly={!data.isNew}
        pattern="[a-z0-9]+(-[a-z0-9]+)*"
        placeholder={t("wSlugAuto")}
        size={Math.max(4, fields.slug.length)}
        class="bg-transparent font-mono text-muted outline-none read-only:text-faint placeholder:text-faint-3 focus:text-ink"
      />
    </label>
  </div>

  <input type="hidden" name="category" value={fields.category} />
  <input type="hidden" name="date" value={fields.date} />
  <input type="hidden" name="readTime" value={fields.readTime} />
  <input type="hidden" name="coverImage" value={fields.coverImage} />
  <input type="hidden" name="coverCaption" value={fields.coverCaption} />
  {#if fields.featured}<input type="hidden" name="featured" value="on" />{/if}

  <div role="tablist" class="mb-5.5 flex items-center gap-1 border-b border-hair">
    <button
      type="button"
      role="tab"
      aria-selected={tab === "write"}
      class={tabClass(tab === "write")}
      onclick={() => setTab("write")}
    >
      {t("wWrite")}
    </button>
    <button
      type="button"
      role="tab"
      aria-selected={tab === "preview"}
      class={tabClass(tab === "preview")}
      onclick={() => setTab("preview")}
    >
      {t("wPreview")}
    </button>
    {#if tab === "write"}
      <span class="ml-auto text-[12px] text-faint-3">{t("wImages")}</span>
    {/if}
  </div>

  <textarea
    bind:this={bodyKo}
    name="body"
    bind:value={fields.body}
    onpaste={onPaste}
    ondragover={onDragOver}
    ondragleave={() => (dropping = false)}
    ondrop={onDrop}
    aria-label={t("wWrite")}
    placeholder={t("wBody")}
    class="{bodyClass} {dropping ? dropClass : ''}"
    class:hidden={tab !== "write" || ed !== "ko"}></textarea>
  <textarea
    bind:this={bodyEnEl}
    name="bodyEn"
    lang="en"
    bind:value={fields.bodyEn}
    onpaste={onPaste}
    ondragover={onDragOver}
    ondragleave={() => (dropping = false)}
    ondrop={onDrop}
    aria-label="English body"
    placeholder="Write in Markdown"
    class="{bodyClass} {dropping ? dropClass : ''}"
    class:hidden={tab !== "write" || ed !== "en"}></textarea>

  {#if tab === "preview"}
    <div class="min-h-[40vh]">
      <Prose>
        <!-- eslint-disable-next-line svelte/no-at-html-tags -->
        {@html previewHtml}
      </Prose>
    </div>
  {/if}

  <div
    class="fixed inset-x-0 bottom-0 flex items-center gap-3 bg-linear-to-t from-bg from-60% to-transparent px-[max(20px,calc(50vw-340px))] py-3.5"
  >
    <span
      role="status"
      class="flex-1 text-[13px] tabular-nums {form?.error || note
        ? 'text-[#ff9a7a]'
        : 'text-faint'}"
    >
      {#if form?.error}
        {form.error.startsWith("Fill in") ? t("wNeed") : form.error}
      {:else if note}
        {note}
      {:else if saved}
        {t("wSaved")}
      {:else}
        {info}
      {/if}
    </span>
    <label class="flex items-center gap-1.5 text-[13px] text-muted">
      <input type="checkbox" name="draft" bind:checked={fields.draft} class="accent-accent" />
      {t("wDraft")}
    </label>
    <button
      disabled={saving}
      class="h-9 rounded-lg bg-accent px-4 text-[14px] font-[550] text-[#140b05] transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-soft disabled:opacity-60"
    >
      {saving ? t("wSaving") : data.isNew ? t("wPublish") : t("wUpdate")}
    </button>
  </div>
</form>

{#if !data.isNew}
  <form method="post" action="?/delete" class="mx-auto -mt-28 mb-40 max-w-170 px-7 text-[13px]">
    {#if confirmingDelete}
      <span class="mr-3 text-muted">{t("wConfirmDelete")}</span>
      <button class="mr-2 text-[#ff9a7a] underline underline-offset-2">{t("wYesDelete")}</button>
      <button
        type="button"
        class="text-muted underline underline-offset-2"
        onclick={() => (confirmingDelete = false)}
      >
        {t("wCancel")}
      </button>
    {:else}
      <button
        type="button"
        class="text-faint hover:text-[#ff9a7a]"
        onclick={() => (confirmingDelete = true)}
      >
        {t("wDelete")}
      </button>
    {/if}
  </form>
{/if}
