# AGENTS.md: informedcrew

Rules for every agent working in this repo, whichever tool it runs in. `CLAUDE.md` repeats the repo rules word for word, and a test keeps the two copies the same.

informedcrew.com is the Sandiebeach LLC umbrella site. It links to [Informed News](https://news.informedcrew.com) and [Kaiomen](https://kaiomen.informedcrew.com). What it is for is in [docs/VISION.md](docs/VISION.md), what comes next is in [docs/ROADMAP.md](docs/ROADMAP.md), and what Phil has decided is in [docs/DECISIONS.md](docs/DECISIONS.md).

## Repo rules

- **Merging:** Agents do not merge. Phil merges every PR. Agents merge only when Phil explicitly asks, with the required checks green, the run linked, and no ruleset bypass.
- **Accounts:** No own auth, user store, password handling or sessions, and no user data in this repo or its Workers. Use informed-news accounts.
- **Pricing and signup:** Pricing shows only what informed-news has decided and needs informed-news sign-off. Until shared auth exists, signup is plain copy linking to news.informedcrew.com, with no data-collecting form.
- **Third parties:** No third-party scripts, analytics, pixels, cookies, CDN fonts or embeds unless Phil approved that exact item.
- **Secrets:** No secrets, tokens or personal data in the repo. Secrets live only in GitHub Actions secrets and variables.
- **Ledger:** informed-news owns the Ledger. Never edit philga7/informed-news; propose Ledger changes to its owner through Phil. A refresh is a normal ticket and PR. A PR that changes `design/ledger/` without a matching `SOURCE.json` update from a newer informed-news commit is BLOCKED until Phil decides. Every UI change follows `design/ledger/tokens.css`, `design/ledger/LEDGER.md` and `design/ledger/SOURCE.json`, plus this site's own `design/site/tokens.css` and `design/site/SITE.md`, and includes a side-by-side check against news.informedcrew.com at 390 and 1280 px wide.
- **Boundaries:** Do not change philga7/informed-news or the other informedcrew sites.
- **Production:** Promote a release to production only after QA PASSED for it, and only with the promote workflow. Grok Bot runs it when every QA check passes. Any failed check stops the release and goes to Phil. DNS, custom domains and Cloudflare Access change only on Phil's go, except that the deploy workflows connect qa.informedcrew.com and informedcrew.com.
- **Work hours:** Weekday repo and Jira writes between 9 AM and 6 PM ET wait until after 6 PM unless Phil says now.

## How work ships

- Every ticket follows the [crew ship loop](.cursor/skills/crew-ship-loop/SKILL.md). The Jira project is CREW.
- Phil confirms the builder for each prompt. The default is Phil's own Claude Code session.
- PR titles and commits are Conventional Commits scoped to CREW keys, such as `chore(CREW-1): scaffold repo`. The **PR title** check rejects any other title.
- Each PR updates `docs/DECISIONS.md` directly when it adds a decision file.
- Newly found work is proposed in the PR body, never filed in Jira.

## Stack

npm, Node 26, Astro with static output in `dist/`, ESLint and Prettier. Cloudflare's `cf` CLI deploys it ([runbook](docs/RUNBOOK.md)). Every dependency is pinned to an exact version. Why: [scaffold tooling](docs/decisions/2026-12-31-scaffold-tooling.md).
