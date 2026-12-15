# Translation review

Machine translations are drafts: Jungin rewrites them by hand. Those edits are the best
signal for what the translation prompt (`src/lib/server/translate-prompt.ts`) gets wrong, so
a weekly review compares the two and tunes the prompt.

## Where the data is

`GET https://yujungin.com/api/translation-review` returns, for every published post that
has had a machine translation:

- `korean`: the Korean title and body
- `machine`: what Claude wrote (kept even after the English is edited)
- `published`: the English version now on the site
- `status`: `edited` (rewritten by hand), `untouched`, or `removed`
- `prompt`: the `PROMPT_VERSION` that made the draft (`null` for drafts made before versions)

Only `edited` items carry signal. A draft is archived when Claude writes it, and also when
the editor replaces an older machine translation that was never archived.

## Weekly procedure

1. Fetch the endpoint. Keep `edited` items not reviewed before (see the log below).
2. Diff `machine` against `published` per paragraph. Ignore edits that add or remove
   content (the author changing what they say); keep edits that say the same thing
   differently.
3. Group the edits into patterns (literal idiom, heading style, hedging, laughter, names,
   register, ...). A pattern needs to show up at least twice, or once very clearly, before it
   goes into the prompt.
4. If there is a new pattern, or an existing rule is ignored, edit `SYSTEM`, bump
   `PROMPT_VERSION`, and open a PR with before/after pairs (Korean, machine, Jungin's
   version) for each change. Prefer sharpening an existing rule over adding a new one, and
   keep the prompt short. Never merge it: Jungin decides.
5. Add a line to the log below in the same PR (or in a docs-only PR when nothing changed in
   the prompt, which is fine to skip if there were no new edited posts at all).

## Log

| Date       | Posts reviewed             | Outcome                                                              |
| ---------- | -------------------------- | -------------------------------------------------------------------- |
| 2026-12-15 | 2026-12-16-nm4u (feedback) | Prompt v2026-12-15.2: idioms, question headings, ㅋㅋ, hedges, names |
