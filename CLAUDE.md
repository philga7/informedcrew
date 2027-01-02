# CLAUDE.md: informedcrew

Read [AGENTS.md](AGENTS.md) first. It holds the repo rules, which are repeated below, and how work ships.

## Ship loop

Use the crew ship-loop skill for every CREW ticket. In Claude Code, type `/crew-ship-loop CREW-<n>`, or ask to "use crew-ship-loop for CREW-<n>". The skill is [.cursor/skills/crew-ship-loop/SKILL.md](.cursor/skills/crew-ship-loop/SKILL.md). `.claude/skills/crew-ship-loop` is a link to it, so Claude Code and Cursor run the same file. If the command is not listed, open the file and follow it.

## Commands

Use Node 26 (`nvm use` reads `.nvmrc`).

```bash
npm ci                 # install from the lockfile
npm run dev            # local site
npm run lint           # ESLint, then Prettier in check mode
npm run format         # fix formatting
npm test               # node --test on tests/
npm run build          # build to dist/, then check the output
npm run check:ledger   # check design/ledger/, design/site/ and the site's styles only
npm run check:dist     # check an existing dist/ only
```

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
