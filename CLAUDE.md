# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`yujungin.com` (`yujungin.com`) — a personal, editorial-style tech blog. SvelteKit (Svelte 5 runes) + mdsvex, mostly prerendered, deployed on Netlify. Package manager is **pnpm** (Node 22).

## Commands

```bash
pnpm dev            # dev server → http://localhost:5173
pnpm build          # static build → build/ (also wires the adapter-netlify fallback fn)
pnpm preview        # serve the production build locally
pnpm check          # svelte-kit sync + svelte-check (types); check:watch for watch mode
pnpm test           # vitest run — frontmatter schema + validates EVERY post in src/post
pnpm test:watch     # vitest watch
pnpm lint           # prettier --check . && eslint .
pnpm format         # prettier --write .
```

Run a single test by name: `pnpm exec vitest run -t "rejects a non-ISO date"` (or pass a file path). The CI gate is `check → lint → test → build`; run those four before assuming a change is green.

## Architecture

**Mostly static, posts on demand.** `src/routes/+layout.ts` sets `prerender = true` and `trailingSlash = "never"` globally, but the routes that list or show posts (`/`, `/archive`, `/rss.xml`, `/posts/[slug]`) opt out with `prerender = false` so posts published at runtime appear without a rebuild. They are rendered by the adapter-netlify function and cached on Netlify's CDN under the `posts` cache tag (`src/lib/server/cache.ts`); publishing purges the tag.

**`getAllPosts()` is the single content choke point.** Home, Archive, RSS and prev/next pagers all read through `src/lib/server/posts.ts`. It merges two sources, validates frontmatter, filters drafts, and returns posts newest-first (`PostMeta.source` says which):

- `"file"` — `src/post/*.md` via `import.meta.glob`, compiled by mdsvex. Bad frontmatter throws.
- `"runtime"` — published through the owner-only API and stored in Netlify Blobs (`src/lib/server/store.ts`; `.runtime-posts/` under `pnpm dev`). Rendered to HTML by `src/lib/server/markdown/render.ts`. Invalid ones are logged and skipped. A file post always owns its slug.

It lives under `$lib/server` specifically so **Effect (the validator) never enters the client bundle**.

**Runtime publishing** (`src/routes/api/posts/[slug]/+server.ts`): `PUT` (raw Markdown body) and `DELETE`, gated only by `Authorization: Bearer $BLOG_PUBLISH_TOKEN` (`src/lib/server/auth.ts`, constant-time compare). No accounts. If the env var is unset or under 32 chars the API answers 503. `pnpm blog publish <file.md>` / `pnpm blog delete <slug>` wrap it (`scripts/blog.mjs`). Shared logic lives in `src/lib/server/publish.ts`.

**Sign-in** (`src/lib/server/session.ts`, `src/lib/server/github.ts`, `src/routes/auth/*`): anyone can **Sign in with GitHub** (OAuth app from `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET`, no scopes, `/auth/github?next=…` → `/auth/github/callback`). The session cookie is `<githubId>.<login>.<expiry>.<HMAC(BLOG_PUBLISH_TOKEN, …)>` (30 days, `SameSite=Lax` so it survives the redirect back from GitHub; rotating the token signs everyone out). `hooks.server.ts` sets `locals.user`, and `locals.owner` is true only for `site.ownerGithubId` (numeric id). The owner can also sign in at `/write/login` by pasting the token.

**Web editor** (`/write`, owner only, not linked from the site, `noindex`, `no-store`). **`src/hooks.server.ts` is the gate** for everything under `/write` except `/write/login`: form actions and `+server` handlers don't run layout loads, so never rely on `+layout.server.ts` alone there. `/write/[slug]` edits (`new` = new post) via form fields ↔ Markdown (`src/lib/server/editor.ts`); `/write/preview` renders a live preview. Slugs `new`, `login`, `preview` are reserved.

**Reactions** (`src/lib/server/reactions.ts`, `/api/reactions/[slug]`, `Reactions.svelte`): a fixed emoji set; signed-in GitHub users toggle one of each per post. Stored as one JSON doc per slug in the `reactions` Blobs store, updated with an ETag compare-and-swap. Loaded client-side after the cached post page, never cached itself. Deleting a post deletes its reactions.

**Home is a Penrose diagram** (`src/lib/penrose/engine.js`, mounted by `Penrose.svelte`): posts are events in (t = order within the universe, x = golden-ratio scatter; dates only decide the order) on a conformally compactified diamond, drawn on a 2D canvas. Main sits in the middle; each edge leads to a universe (`src/lib/universes.ts` maps free-form `category` → physics/math/dev/thoughts, unknown → thoughts). Main itself shows the newest three posts of each universe as dim events toward that universe's edge (a post with several tags only in its home universe, so each post is there once), and a light cone that follows the pointer while it is over the diamond (Main's centre otherwise): posts inside the cone light up, the nearest is named, and clicking one flies to it. The cone is painted every frame over the cached layer (`paintMain`). Clicking the selected post again "falls into" it and navigates to `/posts/[slug]`; that page's mini diagram links back to `/?p=<slug>`. `space.ts` (placement, the one view every post is seen in) is shared with the mini diagram. The canvas is only the diamond's bounding square inside a full-size stage that takes the input; while nothing moves the scene is copied from a cached layer at half the frame rate, and `/?perf` prints frame timings in the corner. Pages are CDN-cached, so who is looking is asked client-side, once per page load, via `GET /api/me` (`src/lib/me.svelte.ts`). `Colophon.svelte`, mounted by the root layout, puts the copyright at the bottom right of every page with a "Continue with GitHub" button for a guest or "+ 새 글" for the owner: fixed to the corner on the home page, at the end of pages that scroll, and left out under `/write` (the editor has its own bottom bar). UI strings are KO/EN in `src/lib/i18n.svelte.ts` (server renders KO; the reader's choice applies after hydration). Font is self-hosted Pretendard (`static/fonts`).

**Hawking view** (`src/lib/hawking/`, mounted by `Hawking.svelte`; `?view=hawking`, picked from the view buttons in `Corner.svelte`, `src/lib/view.svelte.ts`): one universe at a time, as a black hole with that universe's posts on a curve winding out of it. `hole.js` is a single WebGL fragment shader that follows each pixel's ray round a spinning (Kerr) hole: Hamilton's equations for light in Kerr-Schild coordinates, midpoint steps that grow with distance (lensed sky, accretion disk reaching in to the innermost stable orbit with its exact Doppler and gravitational shift, photon ring). It sends the ray out from the camera in the hole run backwards in time (spin reversed), because the backward ray itself piles up on the horizon. `kerr.ts` (tested) has what the shader needs from outside: horizon, innermost stable orbit and the hovering camera's frame. `layout.ts` (tested) places the posts, newest nearest the hole, and does the greedy label placement; `engine.js` draws posts and labels on a 2D canvas over the shader, repainted only when something moves, and takes the input. Each universe has its own colours, camera and spin (`LOOKS` in `engine.js`, in `UNIVERSES` order). Picking another universe (buttons below, keys 1-4) dives through the horizon: the camera hovers ever closer without zooming, so the sky around the hole is seen stretched into arcs (`uWarp` brings up more stars for that) until the shadow covers the screen, then the next universe opens through a widening ring. At rest the shader runs at about 30 fps, and its resolution steps down when frames run late (`?scale=1` pins it, `?perf` prints frame time and scale). Without WebGL a plain disc is drawn instead; with reduced motion nothing turns and universes crossfade. While it is up it sets `sky.covered` so `Sky.svelte` stops drawing behind it.

**English versions**: a post may have an English version stored beside it, `<slug>.en` in the runtime store (`.runtime-posts/<slug>.en.md` in dev) or `src/post/<slug>.en.md` for file posts. It carries only `title` in its frontmatter (`Translation` schema); date, category and the rest come from the Korean post. `getAllPosts()` attaches it as `PostMeta.en`; the post page, pager and diagram labels show it when the reader picked EN (`?lang=en` in a link wins), and fall back to Korean with a "Written in Korean only" note. The editor has a 한국어 / English switch, and deleting a post deletes the translation too.

**Auto translation**: after a runtime post is published (editor or API), `requestTranslation` (`src/lib/server/auto-translate.ts`) has Claude write the English version when there is none, or when the stored one is a machine translation (`machine: true`, `source: <hash of the Korean raw>`) made from older Korean. Hand-written English (no `machine` flag) is never overwritten; drafts are skipped; without `ANTHROPIC_API_KEY` nothing happens. In production it calls the Netlify background function `netlify/functions/translate-background.mts` (answers 202, runs up to 15 min), which re-checks before writing and purges the `posts` tag; under `pnpm dev` it translates in-process. The Claude call lives in `src/lib/server/translate-core.ts`, which must stay free of `$app`/`$lib` imports because the function imports it directly. In the editor, saving an untouched machine translation keeps it machine-made, editing it makes it hand-written, and clearing it asks Claude again.

**Editor images**: pasting or dropping an image in `/write/[slug]` uploads it to `POST /write/images` (owner-gated by the hook) → Blobs store `images` (`.runtime-posts/.images/` in dev), served immutably from `/images/<key>`. SVG is refused. The editor has no excerpt field: `excerpt` is saved as the title.

**Frontmatter is an enforced contract** (`src/lib/server/frontmatter.ts`, Effect Schema). A bad/missing field fails the **build** loudly, naming the file and field — and the same `decodeFrontmatter` is exercised in `frontmatter.test.ts` against every real post, so CI catches it too.

- Required: `title`, `date`, `category`, `excerpt`.
- Optional: `readTime`, `featured`, `coverCaption`, `coverImage`, `draft`, `publishedAt` (a UTC timestamp `publishPost` adds when a runtime post first goes public and keeps on later saves; `getAllPosts()` orders same-date posts by it, then by slug).
- `category` is one tag or a list (`category: [물리, 수학]`). Read it through `categoriesOf` / `universesOf` (`src/lib/universes.ts`): a post appears in every universe its tags map to, and the first tag's is its home (prev/next, mini diagram). The editor toggles universe tags and keeps them comma-separated in its form.
- `date` **must be a quoted ISO string** (`date: "2026-06-14"`). Unquoted, YAML parses it as a Date and the string-pattern check fails.
- `readTime` is auto-estimated (~200 wpm from the body) when omitted; the field is an override only.

**The post route is deliberately split** (`src/routes/posts/[slug]/`):

- `+page.server.ts` — server-only: validated `meta` + `prev`/`next`, plus `html` for runtime posts. Keeps Effect server-side.
- `+page.ts` — universal: for file posts, re-resolves the compiled markdown **component** via `import.meta.glob` so it works on both server render and client hydration (the body Component isn't serializable, so it must be reconstructed, not passed through `data`). Runtime posts skip this and render `data.html`.

**Markdown pipelines.** File posts go through mdsvex (`mdsvex.config.js`, wired in `svelte.config.js` via `extensions: [".svelte", ".md"]`); runtime posts go through unified/remark (`src/lib/server/markdown/render.ts`). Both share Shiki + KaTeX from `src/lib/server/markdown/shared.js`, so output matches:

- Code: Shiki, theme `one-dark-pro`. Languages are **preloaded** in the `LANGS` array (`shared.js`) — add a language there before using it in a fence, or it falls back to plain text.
- Math: a custom `rehypeKatex` plugin renders `$inline$` / `$$display$$` at the rehype/HAST stage. This is a workaround — mdsvex 0.12 ships the legacy remark parser, so remark-math's micromark extension never fires. For mdsvex, KaTeX output has its `{`/`}` escaped to HTML entities (`escapeBraces: true`) so Svelte doesn't read them as expression delimiters. Touch this carefully.

**Design tokens** are Tailwind v4 `@theme` declarations in `src/app.css` (colors, type families, animation) — re-theming is a one-file change. `@tailwindcss/typography` is enabled. `Prose.svelte` isolates the `:global()` styling for mdsvex-rendered article HTML.

**Site identity / copy** lives in `src/lib/config.ts` (`site`, nav, socials). `site.url` feeds canonical links and the RSS feed — keep it correct.

See `README.md` for the full file tree and the authoring workflow, and `CONTENT.md` for the (aspirational) content-management roadmap — note CONTENT.md predates a rename and refers to `src/content/posts/` and `src/lib/posts.ts`, which are now `src/post/` and `src/lib/server/posts.ts`.

## Conventions & gotchas

- **Adding a post**: either drop a `.md` in `src/post/` (filename minus `.md` = URL slug), commit, push; or publish it live with `BLOG_PUBLISH_TOKEN=… pnpm blog publish my-post.md`. No registration step.
- **pnpm only** — CI uses `--frozen-lockfile`; don't introduce an npm/yarn lockfile.
- **The schema is the only frontmatter type.** `PostMeta` in `src/lib/types.ts` extends the `Frontmatter` type derived from the Effect schema (a type-only import, so Effect stays server-side). Add a field in `frontmatter.ts` and every consumer sees it.
- **CI/CD** (`.github/workflows/ci.yml`): `validate` runs on every push/PR; `deploy` runs only on `main` and ships via the Netlify CLI. Netlify's own Git auto-builds are intentionally disabled so the two don't race — don't re-enable them.
