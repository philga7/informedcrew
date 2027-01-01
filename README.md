# informedcrew

The source of [informedcrew.com](https://informedcrew.com), the umbrella site of Sandiebeach LLC. It links to [Informed News](https://news.informedcrew.com) and [Kaiomen](https://kaiomen.informedcrew.com).

The site is static HTML built with Astro. It has no accounts, no user data and no third-party scripts. Nothing is deployed from this repo yet; that starts with CREW-3 in the [roadmap](docs/ROADMAP.md).

## Local setup

You need Node 26.13 or later. With nvm, `nvm install` reads the version from `.nvmrc`.

```bash
npm ci
git config --local commit.template .gitmessage
npm run dev
```

## Commands

| Command          | What it does                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------ |
| `npm run lint`   | Runs ESLint, then checks formatting with Prettier                                          |
| `npm run format` | Fixes formatting                                                                           |
| `npm test`       | Runs the tests in `tests/`                                                                 |
| `npm run build`  | Builds to `dist/`, then checks that it exists and loads no script or font from other hosts |

CI runs lint, test and build on every pull request and every push to `main`.

## Release flow

1. A pull request needs a title such as `feat(CREW-4): add landing page`. The **PR title** check enforces it.
2. Phil squash-merges the pull request with that title as the commit subject on `main`.
3. CI runs on that commit. When it passes, the Release workflow runs semantic-release on the same commit.
4. `feat`, `fix`, `perf`, `revert` and breaking changes cut a version: a git tag and a GitHub Release with notes. Other types cut none.

Releases commit nothing back to `main`, so there is no `CHANGELOG.md` and the version in `package.json` stays at `0.0.0`. The notes are on the repo's Releases page. A release deploys nothing.

## Layout

| Path              | What it holds                                                                           |
| ----------------- | --------------------------------------------------------------------------------------- |
| `src/`            | Pages and layouts                                                                       |
| `scripts/`        | The PR title check and the build output check                                           |
| `tests/`          | Tests for the scaffold, workflows, release config and both checks                       |
| `tools/`          | A stand-in that keeps the npm publishing plugin out                                     |
| `docs/`           | [Vision](docs/VISION.md), [roadmap](docs/ROADMAP.md) and [decisions](docs/DECISIONS.md) |
| `.github/`        | CI, PR title and Release workflows, and weekly Dependabot updates                       |
| `.cursor/skills/` | The [crew ship loop](.cursor/skills/crew-ship-loop/SKILL.md)                            |
| `AGENTS.md`       | [Rules for agents](AGENTS.md)                                                           |

Proprietary. See [LICENSE](LICENSE) and [COPYRIGHT.md](COPYRIGHT.md).
