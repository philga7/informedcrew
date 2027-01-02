---
name: crew-ship-loop
description: >-
  Ship ritual for CREW Jira tickets in philga7/informedcrew: pull the ticket,
  grill Phil on design decisions, choose TDD or SDD, build test-first, update
  the docs, open a PR with green CI, and merge only when Phil asks. Use when
  starting or finishing a CREW-* ticket, opening or merging its PR, or closing
  the ticket.
---

# CREW ship loop

How a CREW ticket moves from Jira to a merged PR. The repo rules in [AGENTS.md](../../../AGENTS.md) win over this skill. An explicit instruction from Phil in the prompt wins over both.

## Ask first

- **Merging:** never without Phil's explicit request.
- **Filing Jira issues:** never. Propose them in the PR body.
- **Work hours:** on weekdays from 9 AM to 6 PM ET, hold every repo and Jira write until after 6 PM unless Phil says now.

## Jira

- Site `https://informedcrew.atlassian.net`, project **CREW** only.
- cloudId `ebcd227d-1f6d-4a54-a6d7-cfe70e377a50`. Pass it on every call.
- Look up a ticket's transitions before each move and match them by name. Do not reuse ids from another project.
- If the prompt says Jira is read-only, skip every transition and comment.

## 1. Start

1. Confirm the builder with Phil if the prompt does not settle it. The default is Phil's own Claude Code session.
2. If no key was given, take the next item in [docs/ROADMAP.md](../../../docs/ROADMAP.md).
3. Pull the ticket and its comments. Jira is the source; if it disagrees with the roadmap, Jira wins, and the roadmap is fixed in the same PR. If you cannot reach Jira, ask Phil before going on.
4. Move the ticket to In Progress.
5. Branch from the latest `main`, for example `claude/feat/crew-4-landing-page`. Never commit to `main`.

## 2. Grill

List the design decisions the ticket leaves open. Ask Phil all of them in one batch, with a recommendation for each, and wait for the answers. If there are none, say so and go on. Record the questions and answers in the PR body.

## 3. Choose the approach

State `ticket → approach → one-line reason`. An `Approach:` line in the ticket or prompt wins.

- **TDD** for a change to a single module that takes about 3 tasks or fewer.
- **SDD** for everything else: write a short plan first, build it task by task, then have a fresh reviewer read the whole branch. Do not leave the plan file in the PR.
- **Too big?** Propose a split before building, and let Phil pick the size.

## 4. Build

1. Write the failing test first. Run it, and keep the failing output for the PR body.
2. Implement until it passes.
3. Run `npm run lint`, `npm test` and `npm run build`.
4. informed-news owns the Ledger. Never edit philga7/informed-news; propose Ledger changes to its owner through Phil. A refresh is a normal ticket and PR. A PR that changes `design/ledger/` without a matching `SOURCE.json` update from a newer informed-news commit is BLOCKED until Phil decides. Every UI change follows `design/ledger/tokens.css`, `design/ledger/LEDGER.md` and `design/ledger/SOURCE.json`, plus this site's own `design/site/tokens.css` and `design/site/SITE.md`, and includes a side-by-side check against news.informedcrew.com at 390 and 1280 px wide. Put the screenshots in the PR body.
5. Keep `.cursor/environment.json` lean and safe to run twice: one lockfile install and the commit template, with no services or secrets.

## 5. Update the docs in the same PR

- [docs/ROADMAP.md](../../../docs/ROADMAP.md): mark the ticket delivered and name the next one.
- [docs/VISION.md](../../../docs/VISION.md): change it when the scope or what the site does changes.
- `docs/decisions/YYYY-MM-DD-<slug>.md`: add one when Phil decides something, dated that day, in the shape described in [docs/DECISIONS.md](../../../docs/DECISIONS.md). Add its line to that index in the same PR.

## 6. Open the PR

1. One Conventional Commit per ticket, with the CREW keys as the scope: `feat(CREW-4): add landing page`. When review needs changes, squash back to one commit per ticket.
2. The PR title becomes the squash commit subject on `main`, and semantic-release picks the version from that commit. A `BREAKING CHANGE:` line in the commit body counts too. List every key, and use the highest type in the batch: breaking (`!`), then `feat`, then `fix`, `perf` or `revert`, then the types that cut no release.
3. The body has a summary, the acceptance criteria, the grill answers, the failing test output, a test plan, and **Proposed tickets** (type, one line, why) or "None".
4. Tick a test-plan item only after it has passed. Tick the CI item only when the green **CI** and **PR title** runs are linked.
5. If a check fails, make the smallest fix and push again. Never skip or weaken a test to get green.
6. Stop, and tell Phil the PR is ready.

## 7. Merge, only when Phil asks

1. Confirm **CI** and **PR title** are green on the latest commit and linked in the PR. If either is red or pending, name it and stop.
2. Confirm the PR is mergeable without a ruleset bypass.
3. Squash-merge with the PR title passed as the subject, because GitHub otherwise uses the commit's own subject when a PR has one commit: `gh pr merge <n> --squash --delete-branch --subject "<PR title> (#<n>)"`.
4. Move the ticket to Done.

A merge deploys to QA and can cut a version. It never goes straight to production. When QA passes for a release, Grok Bot promotes it without another approval, so a merge Phil asks for can reach production. Any failed check stops it and goes to Phil. The steps are in [docs/RUNBOOK.md](../../../docs/RUNBOOK.md).
