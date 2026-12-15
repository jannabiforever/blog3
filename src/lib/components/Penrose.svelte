<script lang="ts">
  import { untrack } from "svelte";
  import { goto, replaceState } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { site } from "$lib/config";
  import { i18n, t } from "$lib/i18n.svelte";
  import { createPenrose } from "$lib/penrose/engine.js";
  import { UNIVERSES, universesOf } from "$lib/universes";

  type Post = {
    slug: string;
    title: string;
    date: string;
    category: string | readonly string[];
    en?: { title: string };
  };
  let { posts, select = null }: { posts: Post[]; select?: string | null } = $props();

  let canvas: HTMLCanvasElement;
  let stage: HTMLDivElement;
  let engine: ReturnType<typeof createPenrose> | null = null;
  let liveText = $state("");

  const strings = (lang: "ko" | "en") => ({
    names: [lang === "ko" ? "메인" : "Main", ...UNIVERSES.map((u) => u[lang])],
    copyright: lang === "ko" ? "© 2026 유정인" : "© 2026 Jungin Yu",
    newPost: lang === "ko" ? "새 글" : "New post",
    signIn: lang === "ko" ? "GitHub로 계속" : "Continue with GitHub",
    label: lang === "ko" ? "우주" : "universe",
  });

  $effect(() => {
    // built once per visit; a later ?p= (set just before leaving for a post) must not rebuild it
    const e = untrack(() =>
      createPenrose({
        canvas,
        stage,
        perf: new URLSearchParams(location.search).has("perf"),
        title: site.name,
        // a post with several tags is an event in each of their universes
        posts: posts.flatMap((p) =>
          universesOf(p.category).map((u) => ({
            slug: p.slug,
            title: p.title,
            titleEn: p.en?.title,
            date: p.date,
            universe: UNIVERSES.indexOf(u) + 1,
          })),
        ),
        strings,
        lang: untrack(() => i18n.lang),
        me: null,
        select,
        onOpen: (slug: string) => {
          // coming back lands inside this post's universe, climbing out of its event
          // eslint-disable-next-line svelte/no-navigation-without-resolve
          replaceState(`${resolve("/")}?p=${encodeURIComponent(slug)}`, {});
          goto(resolve("/posts/[slug]", { slug }));
        },
        onWrite: () => goto(resolve("/write/[slug]", { slug: "new" })),
        // a full page load: the OAuth round trip leaves the app and comes back to Main
        onSignIn: () =>
          location.assign(`${resolve("/auth/github")}?next=${encodeURIComponent("/")}`),
        onLive: (text: string) => (liveText = text),
      }),
    );
    engine = e;
    stage.focus({ preventScroll: true });

    // the page is CDN-cached for everyone, so who is looking is asked separately
    fetch(resolve("/api/me"))
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => me && e.setMe(me.owner ? "owner" : me.login ? "user" : "guest"))
      .catch(() => {});

    return () => {
      e.destroy();
      engine = null;
    };
  });

  $effect(() => {
    const lang = i18n.lang;
    untrack(() => engine?.setLang(lang));
  });
</script>

<!-- the diagram is one keyboard stop: arrows move, Enter opens, Esc goes back to Main -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  bind:this={stage}
  tabindex="0"
  role="application"
  aria-label={t("diagram")}
  class="relative flex h-full w-full cursor-grab touch-none items-center justify-center outline-none active:cursor-grabbing"
>
  <!-- the engine sizes this to the diamond's square; the stage around it takes the input -->
  <canvas bind:this={canvas} class="block"></canvas>
</div>
<p class="sr-only" aria-live="polite">{liveText}</p>
