# Public repo and dependency updates (CREW-1)

**Decision:** Phil, Dec 31, 2026:

- **Public repo.** `philga7/informedcrew` is public. This replaces "private repo" in the [setup decision](2026-12-30-setup.md). The code stays proprietary under the [license](../../LICENSE).
- **Contact.** `LICENSE` gives a GitHub profile as the contact instead of a personal email address. The rest matches the informed-news license.
- **Advisories.** Known security advisories in the build and release tools are fixed rather than left alone.

How CREW-1 carries out the second point:

- `overrides` in `package.json` moves `css-select` and `css-what`, which Astro's SVG tool uses, to fixed versions. Remove each override once `svgo` asks for a fixed version itself.
- `tools/no-npm-publish` stands in for `@semantic-release/npm`. That plugin bundles the whole npm CLI, which has open advisories, and this repo never publishes to npm.
- Dependabot opens update pull requests each Saturday. Phil merges them like any other.

**Why:** Phil made the repo public on Dec 31, 2026. Small weekly updates keep fixes from piling up.

**What it rules out:** Publishing to npm without first removing the stand-in, and putting anything in this repo that the public should not read.
