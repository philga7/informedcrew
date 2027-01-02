# informedcrew

The source of [informedcrew.com](https://informedcrew.com), the umbrella site of Sandiebeach LLC. It links to [Informed News](https://news.informedcrew.com) and [Kaiomen](https://kaiomen.informedcrew.com).

The site is static HTML built with Astro. It has no accounts, no user data and no third-party scripts. Cloudflare serves it, and the [runbook](docs/RUNBOOK.md) covers deploys.

## Local setup

You need Node 26.13 or later. With nvm, `nvm install` reads the version from `.nvmrc`.

```bash
npm ci
git config --local commit.template .gitmessage
npm run dev
```

## Commands

| Command          | What it does                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------- |
| `npm run lint`   | Runs ESLint, checks formatting with Prettier, then checks the Ledger copy and site styles             |
| `npm run format` | Fixes formatting                                                                                      |
| `npm test`       | Runs the tests in `tests/`                                                                            |
| `npm run build`  | Builds to `dist/`, then checks that it loads nothing from other hosts and uses only the design tokens |

CI runs lint, test and build on every pull request and every push to `main`.

Three checks keep the site on the informed-news design, the [Ledger](design/ledger/LEDGER.md), plus [its own colors](design/site/SITE.md):

- **Copy:** every file in `design/ledger/` matches its hash in `SOURCE.json`, and no other file is there. Runs in lint and build.
- **Styles:** colors, fonts and corner radii in `src/`, `public/` and the built site come from Ledger tokens or, for colors only, `design/site/tokens.css`, and the only fonts are the two Geist files. Lint checks the source and build checks the output. It reads CSS, Astro, HTML and SVG, not values that a script sets in the browser.
- **Ledger change:** a pull request that changes `design/ledger/` must take it from a newer commit on informed-news `main`. Runs as its own CI job, behind the same **CI** check.

## Release flow

1. A pull request needs a title such as `feat(CREW-4): add landing page`. The **PR title** check enforces it.
2. Phil squash-merges the pull request with that title as the commit subject on `main`.
3. CI runs on that commit. When it passes, the Release workflow runs semantic-release on the same commit.
4. `feat`, `fix`, `perf`, `revert` and breaking changes cut a version: a git tag and a GitHub Release with notes. Other types cut none. The release carries the files CI built.
5. **Deploy QA** puts the same files on qa.informedcrew.com after every merge, released or not.
6. When QA passes for a release, Grok Bot runs **Promote to production**, which puts that release's files on informedcrew.com. Nothing is built again.

Releases commit nothing back to `main`, so there is no `CHANGELOG.md` and the version in `package.json` stays at `0.0.0`. The notes are on the repo's Releases page. Setup, rollback and the first launch are in the [runbook](docs/RUNBOOK.md).

## Layout

| Path              | What it holds                                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------- |
| `src/`            | Pages, layouts and components                                                                                       |
| `public/`         | Response headers for Cloudflare                                                                                     |
| `design/ledger/`  | The pinned copy of the informed-news design, its fonts and its source record                                        |
| `design/site/`    | This site's own colors, and where it departs from the Ledger                                                        |
| `scripts/`        | The PR title, build output, Ledger and deploy checks                                                                |
| `tests/`          | Tests for the scaffold, workflows, release config, home page, deploys and every check                               |
| `tools/`          | A stand-in that keeps the npm publishing plugin out                                                                 |
| `docs/`           | [Vision](docs/VISION.md), [roadmap](docs/ROADMAP.md), [runbook](docs/RUNBOOK.md) and [decisions](docs/DECISIONS.md) |
| `.github/`        | CI, PR title, Release and deploy workflows, and weekly Dependabot updates                                           |
| `.cursor/skills/` | The [crew ship loop](.cursor/skills/crew-ship-loop/SKILL.md)                                                        |
| `AGENTS.md`       | [Rules for agents](AGENTS.md)                                                                                       |

Proprietary. See [LICENSE](LICENSE) and [COPYRIGHT.md](COPYRIGHT.md).
