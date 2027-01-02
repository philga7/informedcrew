# Runbook

How informedcrew.com gets to QA and production. Why it works this way is in the [deploy decision](decisions/2027-01-01-deploy.md).

| Worker            | Address             | Gets a new version                     |
| ----------------- | ------------------- | -------------------------------------- |
| `informedcrew-qa` | qa.informedcrew.com | **Deploy QA**, after every merge       |
| `informedcrew`    | informedcrew.com    | **Promote to production**, run by hand |

Both serve the built files and run no script. Their settings are in [cloudflare.config.ts](../cloudflare.config.ts), and the response headers are in [public/\_headers](../public/_headers).

## Setup

Phil does these once, before the first merge that deploys.

1. **QA sign-in.** In Cloudflare, open **Zero Trust**, then **Access controls**.
   - Under **Service credentials**, create a service token called `informedcrew-qa`. Keep the client ID and secret, because the secret is shown only once.
   - Under **Applications**, add a self-hosted application for `qa.informedcrew.com`. Give it two policies: **Allow** for your own email, and **Service Auth** for that service token.
2. **Deploy token.** Under **Account API tokens**, create a token from the **Edit Cloudflare Workers** template. Limit it to this account and the `informedcrew.com` zone.
3. **GitHub.** In this repo, open **Settings**, then **Secrets and variables**, then **Actions**.
   - Secrets: `CLOUDFLARE_API_TOKEN`, `QA_ACCESS_CLIENT_ID` and `QA_ACCESS_CLIENT_SECRET`.
   - Variable: `CLOUDFLARE_ACCOUNT_ID`.
4. **Grok Bot.** Give it the service token's ID and secret, and a GitHub token limited to this repo with **Actions: read and write**.

Also check in Cloudflare DNS that `qa` has no record yet. The first QA deploy creates it, and would replace an old one.

The deploy token can edit every Worker in the account, including Informed News and Kaiomen. Keep it only in this repo's secrets. Service tokens expire, after a year by default. When this one does, both workflows fail with "Could not read https://qa.informedcrew.com/version.json". Renew it in Cloudflare.

## A normal release

1. Phil merges a pull request. CI runs, and **Deploy QA** puts that build on https://qa.informedcrew.com. A `feat` or `fix` also cuts a release with the same files attached.
2. Startup QA Bot tests the release on QA. It sends the service token as the `CF-Access-Client-Id` and `CF-Access-Client-Secret` headers. https://qa.informedcrew.com/version.json names the commit QA is serving and a checksum of its files.
3. If every check passes, Grok Bot promotes it:

   ```bash
   gh workflow run promote.yml -R philga7/informedcrew -f tag=vX.Y.Z
   ```

4. If any check fails, the release stops there and goes to Phil.

The promote run fails if QA is serving anything else, if the files do not match their checksum, or if informedcrew.com does not answer with the new version.

## The first promotion

The first run connects `informedcrew.com` to the `informedcrew` Worker. That replaces the address's old A, AAAA or CNAME record, which pointed to Hostinger's parked page.

- **Before:** in Cloudflare DNS, export the zone's records, so the old ones can be put back.
- **After:** check that https://informedcrew.com, https://news.informedcrew.com and https://kaiomen.informedcrew.com open, and that the domain still gets mail. The MX and TXT records should be unchanged.
- **To undo it:** remove the custom domain from the `informedcrew` Worker, then put the old record back.

`www.informedcrew.com` is left as it is.

## Put a release back on QA

A later merge replaces what QA is serving. To test or promote an earlier release, run **Deploy QA** with its tag first:

```bash
gh workflow run deploy-qa.yml -R philga7/informedcrew -f tag=vX.Y.Z
```

GitHub keeps one QA deploy waiting at a time. If a run by hand shows as cancelled, a newer deploy took its place, so run it again.

## Roll back production

```bash
gh workflow run promote.yml -R philga7/informedcrew -f tag=vX.Y.Z -f rollback=true
```

This skips the QA check, and works only for a release that was on production before. Releases before v1.1.0 have no files attached and cannot be deployed.

## When a deploy fails

- **"is not set":** a secret or variable from [Setup](#setup) is missing.
- **"belongs to the Worker":** the address is connected to another Worker. Find out why before changing anything.
- **"opens without a sign-in":** QA was deployed, but Cloudflare Access is not protecting it. Fix step 1 of the setup.
- **"Deployed, but not serving yet":** the files are on Cloudflare, but the address did not answer with them within five minutes. A new address can need longer for its certificate. Open its `version.json`, and run the workflow again if the commit is wrong.
