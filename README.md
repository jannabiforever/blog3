# yujungin.com

A personal, editorial-style tech blog — systems & engineering, with detours into math and physics. Built from the `design_handoff` reference (Editorial / Violet).

**Stack:** SvelteKit (Svelte 5 runes) · unified/remark (Markdown) · Shiki (code) · KaTeX (math) · `adapter-netlify` · prerendered, except post pages and listings (rendered on demand, CDN-cached) · Netlify Blobs for the posts.

---

## Quick start

```bash
pnpm install
pnpm dev          # http://localhost:5173
pnpm build        # static output → build/  (also wires Netlify functions)
pnpm preview      # serve the production build locally
pnpm check        # svelte-check (types)
pnpm test         # unit tests (vitest)
```

## Writing a post

**Posts live in Netlify Blobs, not in this repo.** That store is the one place a post exists: it is written from the editor at [`/write`](https://yujungin.com/write) (or the API below) and shows up on Home, Archive, RSS and its own page right away, with no rebuild. The repo holds the code only.

A post is Markdown with frontmatter, stored under its slug (`my-post` → `/posts/my-post`). Frontmatter is validated with **Effect Schema** ([`src/lib/server/frontmatter.ts`](src/lib/server/frontmatter.ts)) when the post is published, so a missing or malformed field is refused with the field named.

```markdown
---
# required
title: Designing a write-ahead log that survives power loss
date: "2026-06-14" # ISO, quoted (YAML would otherwise parse it as a Date)
category: Systems
excerpt: One or two sentences used in listings, the post dek, and RSS.
# optional
featured: true # promotes it to the Home "Featured" slot
coverCaption: figure 1 — the durable write path # hero caption
cover: false # set false to hide the hero figure
draft: true # hides from listings, feed, and build
readTime: 8 min # overrides the automatic word-count estimate
---

Body in Markdown. The first paragraph gets the floated drop-cap automatically.
```

`readTime` is **auto-estimated** from word count (~200 wpm) — only add it to override.

Supported in the body:

- **Code** — fenced blocks (` ```rust `) are highlighted by Shiki with the design's dark theme. Languages preloaded in [`src/lib/server/markdown/shared.js`](src/lib/server/markdown/shared.js): rust, ts, js, bash, python, toml, sql, c, go, json, yaml, css, html, svelte, diff.
- **Math** — `$inline$` and `$$display$$` via KaTeX.
- **Pull quotes** — Markdown blockquotes (`>`) render as the centered editorial quote.

## Publishing

**In the browser:** go to [`/write`](https://yujungin.com/write) and **Sign in with GitHub** (only the owner's account is let in; pasting the token also works). You stay signed in for 30 days. Then write in Markdown with the post fields above the body. Preview shows exactly how it will render. Publish/Update saves it live; tick **Draft** to keep it hidden. Posts can be edited or deleted from the same page.

**One-time setup:** generate a secret (`openssl rand -hex 32`) and set it as `BLOG_PUBLISH_TOKEN` in Netlify → Site configuration → Environment variables (functions scope), then redeploy. Without it, or with one under 32 characters, the publishing API is switched off. It also signs the editor's session cookie, so you never need to type it if you use GitHub sign-in.

**GitHub sign-in setup (one time):** GitHub → Settings → Developer settings → OAuth Apps → New OAuth App. Homepage URL `https://yujungin.com`, Authorization callback URL `https://yujungin.com/auth/github/callback`. Copy the Client ID and generate a client secret, then set them in Netlify as `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` (functions scope) and redeploy. Anyone can then sign in to react to posts (👍 ❤️ 🎉 🤔 👀 under each post); only `site.ownerGithubId` in `src/lib/config.ts` can use `/write`. Until those two variables are set, the reaction bar and the GitHub button stay hidden.

From a terminal instead (also what Claude uses to publish for you):

```bash
export BLOG_PUBLISH_TOKEN=…                # the same secret
pnpm blog list                             # every post, drafts included (--json for details)
pnpm blog pull my-post --dir drafts        # → drafts/my-post.md (+ my-post.en.md) to edit
pnpm blog get my-post [--english]          # print the stored Markdown instead
pnpm blog publish ~/drafts/my-post.md      # → /posts/my-post (re-run to update)
pnpm blog publish draft.md --slug my-post  # pick the slug explicitly
pnpm blog publish my-post.md --en my-post.en.md   # with a hand-written English version
pnpm blog en my-post my-post.en.md         # set only the English version
pnpm blog en my-post --remove              # drop it; Claude translates the post again
pnpm blog image figure.png                 # upload → prints ![](/images/…) to paste in
pnpm blog delete my-post
```

`BLOG_URL=http://localhost:5173` points the CLI at `pnpm dev` (posts then go to a gitignored `.runtime-posts/` folder, the local stand-in for Blobs). Under the hood it's the owner-only API, every call with `Authorization: Bearer <token>`: `GET /api/posts` (list), `GET`/`PUT`/`DELETE /api/posts/<slug>` (raw Markdown body), `PUT`/`DELETE /api/posts/<slug>/en` and `POST /api/images` (multipart `file`). An English version follows the editor's rules: text identical to what is stored is left alone (so a pulled, untouched machine translation stays machine-made), anything else is saved as hand-written with the `machine`/`source` marks dropped, so Claude never overwrites it.

---

## Architecture

```
src/
├─ app.css                  Design tokens (CSS variables) + base + .wrap columns
├─ app.html                 Google Fonts (Newsreader / IBM Plex Sans / IBM Plex Mono)
├─ lib/
│  ├─ config.ts             Site identity, nav, social — all editable copy
│  ├─ types.ts              PostMeta / YearGroup
│  ├─ server/posts.ts       getAllPosts() — reads the store, Effect-validated frontmatter
│  ├─ server/store.ts       Netlify Blobs (a local folder under `pnpm dev`)
│  ├─ utils/{date,group}.ts shortDate / dottedDate / year / groupByYear
│  └─ components/
│     ├─ Header.svelte  Footer.svelte           global chrome
│     ├─ Eyebrow.svelte Byline.svelte Figure.svelte   shared primitives
│     ├─ FeaturedPost.svelte PostRow.svelte ArchiveRow.svelte  list items
│     ├─ PostNav.svelte                         prev / next pager
│     └─ Prose.svelte                           article-body reading styles
└─ routes/
   ├─ +layout.svelte/.ts    chrome + `prerender = true`
   ├─ +page.svelte/.server  Home (masthead · featured · latest)
   ├─ archive/+page.*       year-grouped index
   ├─ posts/[slug]/         +page.server (meta, rendered HTML, prev/next)
   ├─ subscribe/            stub
   ├─ rss.xml/+server.ts    RSS feed
   └─ +error.svelte         404 / error
```

**Content pipeline.** Listings, the post pages, and the feed all load through `src/lib/server/posts.ts` — server-only, so Effect Schema never ships to the browser. It reads every post from the store ([`src/lib/server/store.ts`](src/lib/server/store.ts)), and the post route renders the Markdown to HTML on the server ([`src/lib/server/markdown/render.ts`](src/lib/server/markdown/render.ts)).

**Design tokens** live as CSS variables in `app.css` (colors, type families, widths, and the tweakable reading params `--prose-leading` / `--code-pad` / `--code-radius`). Components reference the variables, so re-theming (e.g. the blue sibling palette from the handoff) is a one-file change.

**Component split** follows the handoff's repeated patterns: primitives reused across views (`Eyebrow`, `Byline`, `Figure`), one component per list-row type, and `Prose` isolating all the `:global()` styling for the rendered article HTML. One-off layout (the hero, the archive header) stays inline in its route rather than being prematurely abstracted.

## CI / CD

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push to `main` and on pull requests:

1. **`validate`** — `pnpm check` (types), `pnpm test` (unit tests), then `pnpm build`.
2. **`deploy`** — runs only after `validate` passes on `main`. Ships to Netlify with the Netlify CLI (`netlify deploy --build --prod`), which runs the same `@netlify/build` pipeline as a native Git deploy: the committed `netlify.toml` build command plus the adapter-netlify output (publish dir + the fallback function).

**One-time setup** in the GitHub repo → _Settings → Secrets and variables → Actions_:

| Secret               | Where to find it                                                  |
| -------------------- | ----------------------------------------------------------------- |
| `NETLIFY_AUTH_TOKEN` | Netlify → _User settings → Applications → Personal access tokens_ |
| `NETLIFY_SITE_ID`    | Netlify → _Site configuration → General → Site ID_                |

Because deploys now run from Actions, **turn off Netlify's own Git auto-builds** (Netlify → _Site configuration → Build & deploy → Continuous deployment → Stop builds_) so the two don't race. `netlify.toml` stays committed — the CLI build reads it.

Before going live, set the real values in [`src/lib/config.ts`](src/lib/config.ts) (`site.url`, social links) so canonical URLs and the RSS feed are correct.
