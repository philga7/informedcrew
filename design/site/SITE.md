# This site's own design

informedcrew.com follows the [Ledger](../ledger/LEDGER.md), the Informed News design. This folder holds what the site adds to it: seven colors, and the few places where it departs from the Ledger. For everything not listed here, the Ledger decides.

informedcrew owns this folder, so a change here needs no informed-news commit. It does need Phil's OK, like any design change.

## Colors

| Token                   | What it is for                                                                   |
| ----------------------- | -------------------------------------------------------------------------------- |
| `--color-rollout`       | Green, for what has shipped: lit dots, the main button and the profile's section |
| `--color-bug`           | Red, for the one bug dot at the top. Nothing else uses it                        |
| `--color-kaiomen`       | Kaiomen's own color: its name and its lit dots                                   |
| `--color-kaiomen-bg`    | The background of Kaiomen's section                                              |
| `--color-kaiomen-dot`   | Kaiomen's unlit dots                                                             |
| `--color-kaiomen-text`  | Kaiomen's description                                                            |
| `--color-kaiomen-muted` | Kaiomen's status line                                                            |

The other colors on the page are Ledger tokens. Unlit dots outside Kaiomen's section use `--color-rule`, and the lit dots and button of Informed News use `--color-accent`.

## Where the site departs from the Ledger

- **A green section.** The Ledger keeps green for small status chips. Here the profile's section is solid `--color-rollout`, with `--color-bg` text.
- **Colored dots.** Fields of dots show how far out each product is. They are drawn when the site is built, and they do not move.
- **A green main button.** The Ledger's main button is blue. Here blue belongs to Informed News.
- **Larger headlines and text.** Sizes grow with the window, up to 132 px for the headline. They are written in the page, because the Ledger has no tokens for them.
- **Geist, not Geist Mono,** on buttons, navigation and the footer. The page uses no Geist Mono.
- **Full-width sections** instead of one centered column of panels. Below 800 px, not 640, they stack, the section links in the header hide, and buttons fill the width.

Kaiomen's name is a drawn shape, not text in a third font. It was traced from Lora SemiBold Italic, whose license (the SIL Open Font License) allows that. No Lora file is in this repo or on the site.

## What the checks enforce

`scripts/check-ledger.mjs` reads `tokens.css` beside the Ledger's tokens, in lint and after the build. The file may define only new `--color-*` tokens, in `:root`, as hex colors. A font, a corner radius or a Ledger token defined again fails. Site styles must still name every color through a token from one of the two files.
