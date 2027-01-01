# Scaffold tooling (CREW-1)

**Decision:** Phil, Dec 31, 2026, answering the six setup questions for CREW-1 and accepting each recommendation:

1. **Package manager.** npm throughout, not Bun.
2. **Site build.** Astro with static output, not plain HTML with a build script or SvelteKit.
3. **Node version.** Node 26, not Node 22.
4. **Linter.** Pinned ESLint and Prettier, not a script of our own.
5. **Claude automation.** Neither the Claude review workflow nor the `@claude` builder workflow for now.
6. **Release writes.** semantic-release publishes tags and GitHub Releases with the Actions token. It commits nothing to `main`.

Phil also confirmed that Claude builds CREW-1.

**Why:**

1. This is one small package, and the informed-news release setup it is modeled on already uses npm.
2. Pages can share a layout, the output is static files with no browser JavaScript by default, and the build can include the Ledger files that CREW-2 adds.
3. Node 26 is the current LTS, supported until April 2029. Node 22 support ends in April 2027, and semantic-release 26 needs Node 26.13 or later.
4. ESLint catches code mistakes, and Prettier fails on malformed YAML, JSON, Markdown and CSS.
5. Each workflow needs a Claude token secret in the repo, and CREW-2 needs neither.
6. No deploy key has to bypass the rules on `main`, and each tag points to the exact commit CI tested, which CREW-3 needs.

**What it rules out:** A second lockfile, a `CHANGELOG.md` or version bump committed by a release, a `RELEASE_DEPLOY_KEY`, and running this repo's release on Node older than 26.13. Adding either Claude workflow later is a new decision.
