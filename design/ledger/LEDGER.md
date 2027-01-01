# The Ledger

The Ledger is the design of Informed News, as shipped on news.informedcrew.com. informed-news owns it. This folder is a pinned copy, so informedcrew.com can look the same. `SOURCE.json` records the commit it comes from and the hash of every file.

The values are read from the shipped code of the public pages: the signed-out landing page, its example story card and the footer. The Round 5 drawings are not a source.

## Rules

1. **Background.** Pages are dark: `--color-bg` behind everything. There is no light version.
2. **Body text and headings** are in Geist (`--font-sans`).
3. **Buttons, navigation, labels and the footer** are in Geist Mono (`--font-mono`). So are small facts such as dates and sources.
4. **Links** match the text around them, with no underline, and turn blue (`--color-accent`) on hover. Two kinds start blue: a "more" link in a panel heading, and a source link in a story.
5. **The main button** is solid blue with dark text. Other buttons are transparent with a `--color-control` border.
6. **Panels** are separated by 1 px solid borders, not by depth: `--color-panel` on the page background, a `--color-rule` border and a `--radius-panel` corner.
7. **No shadows and no gradients** on the public pages.
8. **Panel headings** are small labels: `--text-label`, uppercase, `--tracking-label`, `--color-muted`.
9. **Green, amber and red** mark status in small bordered chips only. They never color body text or whole panels.

## Spacing and size

- The page is one centered column, `--size-page` at its widest, with `--space-page` around it.
- Sections are `--space-section` apart. Side-by-side columns are `--space-column` apart and wrap when they run out of room.
- Panels sit in a grid, `--space-panel-gap` apart, in as many equal columns of at least 240 px as fit.
- A line that closes the header sits `0.6rem` under it.
- Everything a finger taps is `--size-tap` high. Footer links and "more" links are `--size-tap-compact` on wide screens, and footer links grow to `--size-tap` on narrow ones. Source links and story chips are 28 px high on wide screens.
- The heading is at most `20em` wide and the intro under it `30em`.

## Narrow screens

There is one breakpoint: `@media (max-width: 39.99rem)`, just under 640 px. CSS cannot read a token inside a media query, so write it out. Below it:

- The page uses `--space-page-narrow`, and sections are `--space-section-narrow` apart.
- The heading drops to `--text-heading-narrow` and the intro to `--text-body`. A story title drops from `--text-title` to `--text-lede`.
- Buttons stack and take the full width, and the footer stacks with `--space-footer-narrow`.
- Long words wrap. Nothing scrolls sideways at 390 px.

## Tokens

Paths are in philga7/informed-news. These short names are used below:

- fonts: `apps/web/src/lib/fonts.css`
- layout: `apps/web/src/routes/+layout.svelte`
- landing: `apps/web/src/lib/landing/LandingPage.svelte`
- card: `apps/web/src/lib/landing/ExampleStoryCard.svelte`
- footer: `apps/web/src/lib/landing/SiteFooter.svelte`

### Fonts

| Token         | Use                                                 | Source |
| ------------- | --------------------------------------------------- | ------ |
| `--font-sans` | Body text and headings                              | fonts  |
| `--font-mono` | Buttons, navigation, labels, small facts and footer | fonts  |

Both fonts are variable, weight 100 to 900, upright only, and load with `font-display: swap`. The landing page uses 400 for text, 500 for labels and entry headlines, and 600 for headings and the main button. `apps/web/src/app.html` preloads both files. `OFL.txt` is their license and stays with them.

### Colors

| Token                    | Use                                                                   | Source                  |
| ------------------------ | --------------------------------------------------------------------- | ----------------------- |
| `--color-bg`             | Page and footer background; text on the main button                   | layout, landing, footer |
| `--color-panel`          | Panel background                                                      | landing, card           |
| `--color-panel-raised`   | Lines between rows inside a panel; raised panels in the signed-in app | card                    |
| `--color-rule`           | Panel borders, and the lines under the header and above the footer    | landing, card, footer   |
| `--color-control`        | Borders of buttons and neutral chips                                  | landing, card           |
| `--color-text`           | Main text, headings and links                                         | landing, card           |
| `--color-text-secondary` | Intro and panel text; neutral chips                                   | landing, card           |
| `--color-muted`          | Labels, quiet links and footer text                                   | landing, card, footer   |
| `--color-accent`         | Link hover, the main button, "more" and source links                  | landing, card, footer   |
| `--color-green`          | Text of a green chip                                                  | landing, card           |
| `--color-green-border`   | Border of a green chip                                                | landing, card           |
| `--color-amber`          | Text of an amber chip                                                 | landing, card           |
| `--color-amber-border`   | Border of an amber chip                                               | landing, card           |
| `--color-red`            | Text of an active story's status                                      | card                    |
| `--color-red-border`     | Border of an active story's status                                    | card                    |
| `--color-inset`          | Background of the "NOW" box inside a panel                            | card                    |
| `--color-inset-border`   | Border of that box                                                    | card                    |
| `--color-inset-text`     | Text in that box                                                      | card                    |

`apps/web/src/lib/dashboard/entryLabels.ts` decides which label gets which chip color.

### Corners and lines

| Token              | Use                                                       | Source                |
| ------------------ | --------------------------------------------------------- | --------------------- |
| `--radius-chip`    | Chips                                                     | landing, card         |
| `--radius-control` | Buttons                                                   | landing               |
| `--radius-inset`   | A box inside a panel                                      | card                  |
| `--radius-panel`   | Panels                                                    | landing, card         |
| `--border-line`    | Width and style of every line; add a color token after it | landing, card, footer |

### Type

| Token                      | Use                                         | Source          |
| -------------------------- | ------------------------------------------- | --------------- |
| `--text-chip`              | Chips                                       | landing, card   |
| `--text-label`             | Labels, panel headings, dates and sources   | landing, card   |
| `--text-small`             | Footer and fine print                       | landing, footer |
| `--text-control`           | Header navigation and buttons               | landing         |
| `--text-panel`             | Panel text and entry headlines              | landing, card   |
| `--text-body`              | Base size; the intro on narrow screens      | landing         |
| `--text-lede`              | The intro; a story title on narrow screens  | landing, card   |
| `--text-title`             | A story title                               | card            |
| `--text-heading`           | The page heading                            | landing         |
| `--text-heading-narrow`    | The page heading on narrow screens          | landing         |
| `--leading-body`           | Line height of text                         | landing, footer |
| `--leading-title`          | Line height of a story title                | card            |
| `--leading-heading`        | Line height of the page heading             | landing         |
| `--leading-heading-narrow` | The same on narrow screens                  | landing         |
| `--tracking-heading`       | Letter spacing of the page heading          | landing         |
| `--tracking-chip`          | Letter spacing of chips                     | landing, card   |
| `--tracking-tag`           | Letter spacing of the "NOW" tag             | card            |
| `--tracking-label`         | Letter spacing of labels and panel headings | landing, card   |

### Space and size

| Token                    | Use                                                | Source          |
| ------------------------ | -------------------------------------------------- | --------------- |
| `--size-page`            | Widest the page gets                               | landing         |
| `--size-tap`             | Smallest height of a button or navigation link     | landing, footer |
| `--size-tap-compact`     | The same for footer and "more" links, wide screens | landing, footer |
| `--space-page`           | Around the page                                    | landing         |
| `--space-page-narrow`    | Around the page on narrow screens                  | landing         |
| `--space-section`        | Between sections                                   | landing         |
| `--space-section-narrow` | Between sections on narrow screens                 | landing         |
| `--space-column`         | Between side-by-side columns                       | landing         |
| `--space-stack`          | Between the heading, intro and buttons             | landing         |
| `--space-header`         | Between header items                               | landing         |
| `--space-panel`          | Inside a panel                                     | landing, card   |
| `--space-panel-gap`      | Between panels                                     | landing         |
| `--space-inset`          | Inside a box in a panel                            | card            |
| `--space-row`            | Above and below a row in a panel                   | card            |
| `--space-heading`        | Under a panel heading                              | landing, card   |
| `--space-control`        | Inside a button                                    | landing         |
| `--space-control-gap`    | Between buttons                                    | landing         |
| `--space-chip`           | Inside a chip                                      | landing, card   |
| `--space-chip-gap`       | Between chips                                      | landing         |
| `--space-footer`         | Inside the footer                                  | footer          |
| `--space-footer-narrow`  | Inside the footer on narrow screens                | footer          |
| `--space-footer-gap`     | Between footer items                               | footer          |

## What is left out

informed-news has about 96 colors across the signed-in app, many of them near-duplicates. This copy has only the 18 above. It also leaves out the blue box of `apps/web/src/lib/shell/MaintenanceBanner.svelte`, and the heading sizes and blue outline particular to `apps/web/src/lib/landing/HowItWorksPage.svelte`. Pill and circle corners (`999px`, `50%`) are left out too. If a page here needs one of these, take it through a refresh; do not invent a value.

## What the checks enforce

`scripts/check-ledger.mjs` runs in lint and after the build. Site styles must name colors, fonts and corners through these tokens, even where a literal would be the same value. The only other values allowed are `inherit`, `transparent`, `currentColor`, `none` and `0`. Spacing and type sizes are documented here but not enforced.

An SVG in its own file cannot read these tokens, so the check rejects colors in it. Put the SVG in the page instead.

## Refreshing the copy

A refresh is a normal ticket and pull request, and needs a newer commit on informed-news `main`.

1. Pick the commit, and compare the sha256 of each file under `upstream.files` in `SOURCE.json` with that commit. Where nothing differs, no value has changed.
2. Copy the two fonts and `OFL.txt` byte for byte. Update `tokens.css` and this file from the changed sources.
3. Run `npx prettier --write design/ledger`. Do this before hashing.
4. In `SOURCE.json`, update `upstream.commit`, `copiedOn`, and every sha256 under `upstream.files` and `files`. Run `npm run lint`.
5. Compare this site with news.informedcrew.com side by side at 390 and 1280 px wide, and put the screenshots in the pull request.

CI blocks a change to this folder whose `SOURCE.json` does not name a newer informed-news commit.
