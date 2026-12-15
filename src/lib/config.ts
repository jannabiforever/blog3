export const site = {
  name: "yujungin.com",
  title: "yujungin.com",
  // The live primary domain: Netlify redirects www.yujungin.com here.
  url: "https://yujungin.com",
  timeZone: "Asia/Seoul",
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
    instagram: "https://www.instagram.com/4ortis_mane/",
    rss: "/rss.xml",
    email: "mailto:jungini1226@gmail.com",
  },
  // Empty hides the subscribe form and header CTA. The Buttondown handle is "jungini1226".
  newsletter: {
    username: "",
  },
} as const;
