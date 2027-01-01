# Ledger copy (CREW-2)

**Decision:** Phil, Dec 31, 2026, accepting the recommendation for each of the five CREW-2 questions:

1. **Tokens.** The 18 colors that the informed-news landing page, its example story card and its footer use, with the radii 4, 6, 8 and 10 px. Not all of the 96 or so colors found across informed-news.
2. **Placeholder page.** Styled now with the same text and links, so CREW-3 can deploy it as it is.
3. **Fonts.** Astro bundles them from the single copy in `design/ledger/`. There is no copy in `public/`, and nothing is embedded as base64.
4. **Spacing and type sizes.** Named and documented as tokens. CI enforces only colors, fonts and radii.
5. **Release.** CREW-2 is a `chore` and cuts no release. The first `feat` or `fix` cuts v1.0.0. `.releaserc.json` is unchanged.

The copy is pinned to informed-news commit `932873970656b3eb60849b824c53ac7922d5bd7a`. Phil also confirmed that Claude builds CREW-2.

**Why:**

1. This site has only public pages, and the other colors include near-duplicates such as `#8b8b93` and `#8b8b92`.
2. A real page proves that the fonts and tokens work in the real build.
3. One copy cannot drift from itself, and a font file can be compared with the original byte for byte.
4. The landing page has many one-off sizes, so strict enforcement would mostly get in the way.
5. Nothing is deployed yet, and Phil does not expect large version changes on a web page.

The checks read styles with three pinned development packages: `css-tree` and `@astrojs/compiler-rs`, which Astro already installs, and `parse5`. Text matching would miss styles that a browser accepts.

The page beside news.informedcrew.com: [390 px](../side-by-side/crew-2-390.png) and [1280 px](../side-by-side/crew-2-1280.png).

**What it rules out:** A literal color, font or radius in site styles, even one equal to a token. A font from anywhere else. Editing `design/ledger/` without a newer informed-news commit. A 0.x version.
