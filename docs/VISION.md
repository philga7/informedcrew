# Vision

informedcrew.com is the front door for the Sandiebeach LLC products. A visitor should understand in a minute what each product is and be one click from the one they want. [Informed News](https://news.informedcrew.com) and [Kaiomen](https://kaiomen.informedcrew.com) do the work; this site introduces them.

## Current scope

- A landing page that says what the products are and links to those that are open.
- A pricing page that shows what informed-news has decided.
- A signup page. Until shared accounts exist, it is plain copy that links to news.informedcrew.com.

The landing page is built. It shows each product as a rollout, by how many dots are lit, and ends with Philip Clapper's profile. The other two are not built yet, and the [roadmap](ROADMAP.md) has the order. The site starts from the Informed News design, a pinned copy called the [Ledger](../design/ledger/LEDGER.md), and adds a few [colors of its own](../design/site/SITE.md). Every merge goes to a private QA site, and a release reaches informedcrew.com after it passes QA ([runbook](RUNBOOK.md)).

## What it does not do

- It has no accounts, passwords or sessions of its own, and stores no user data. informed-news owns auth, user data and pricing.
- It does not set prices or announce plans that informed-news has not decided.
- It does not track visitors: no analytics, pixels, cookies or other third-party code unless Phil approves that exact item.
- It does not carry news, stories or product features. Those stay on the product sites.

The choices behind this are in [DECISIONS.md](DECISIONS.md).
