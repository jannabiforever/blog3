/**
 * Site-wide configuration and author identity.
 * Everything the chrome (header/footer), masthead, and feeds need that
 * is NOT per-post lives here, so copy changes never require touching markup.
 */

export const site = {
  name: "yujungin.com",
  title: "yujungin.com",
  url: "https://www.yujungin.com",
  /** The author's time zone; the editor uses it to default a new post's date to "today". */
  timeZone: "Asia/Seoul",
  /**
   * The only GitHub account allowed into the editor (/write); everyone else
   * who signs in with GitHub can only react to posts. Matched on the numeric
   * user id, not the login, so renaming the account can't break it.
   */
  ownerGithubId: 51292893,
  ownerGithubLogin: "jannabiforever",
  description:
    "A personal journal by Jungin on software, with frequent detours into math and physics.",
  tagline: "Super - Personal Blog",
  heroTitle: "Notes on whatever I'm thinking through.",
  heroSub: "Math, physics, neuroscience, software — wherever the curiosity goes.",
  nav: [
    { label: "Writing", href: "/" },
    { label: "Archive", href: "/archive" },
    { label: "About", href: "/about" },
  ],
  social: {
    github: "https://github.com/jannabiforever",
    rss: "/rss.xml",
    email: "mailto:jungini1226@gmail.com",
  },
  /**
   * Newsletter via Buttondown. The static site has no backend, so the form
   * POSTs straight to Buttondown's public embed-subscribe endpoint (no API key).
   *
   * This single `username` flag gates the whole feature: an empty value
   * disables the subscribe form (RSS-only fallback) AND hides the header
   * Subscribe CTA. Currently disabled until the blog has enough traffic to
   * warrant a newsletter — re-enable by restoring the handle ("jungini1226").
   */
  newsletter: {
    provider: "buttondown",
    username: "",
  },
} as const;
