// The checks around a deploy. Each one fails the run rather than guess.
//   promotable            QA is serving the same build as site/ right now
//   rollback              $TAG has been on production before
//   domain <qa|production>  no other Worker has the address
//   wait <qa|production>  the address serves site/, allowing time for a new one to start
//   closed                QA does not open without a sign-in
import process from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';
import config from '../cloudflare.config.ts';
import { readVersion } from './site-files.mjs';

const API = 'https://api.cloudflare.com/client/v4';
const TIMEOUT = 15_000;

const same = (a, b) => a.commit === b.commit && a.files === b.files;
const show = ({ commit, files }) => `${commit} (files ${files.slice(0, 12)})`;

/** The build that `url` is serving. Throws when it cannot be read, including a sign-in page. */
export async function servedVersion({ url, access, fetch = globalThis.fetch }) {
  const headers = access
    ? { 'CF-Access-Client-Id': access.id, 'CF-Access-Client-Secret': access.secret }
    : {};
  let why;
  try {
    const response = await fetch(`${url}/version.json`, {
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (response.status === 200) {
      const { commit, files } = await response.json();
      if (/^[0-9a-f]{40}$/.test(commit) && /^[0-9a-f]{64}$/.test(files)) return { commit, files };
      why = 'it names no build';
    } else {
      why = `it answered ${response.status}`;
    }
  } catch (error) {
    why = error.message;
  }
  throw new Error(`Could not read ${url}/version.json: ${why}`);
}

export async function assertPromotable({ version, ...qa }) {
  const served = await servedVersion(qa);
  if (!same(served, version)) {
    throw new Error(
      `QA is serving ${show(served)}, not ${show(version)}. Put this version back on QA and test it first.`,
    );
  }
}

export async function waitForVersion({ version, tries = 30, delay = 10_000, ...site }) {
  for (let attempt = 1; ; attempt += 1) {
    let problem;
    try {
      const served = await servedVersion(site);
      if (same(served, version)) return;
      problem = `${site.url} is serving ${show(served)}, not ${show(version)}`;
    } catch (error) {
      problem = error.message;
    }
    if (attempt >= tries) throw new Error(`Deployed, but not serving yet. ${problem}`);
    await sleep(delay);
  }
}

export async function assertClosed({ url, fetch = globalThis.fetch }) {
  const { status } = await fetch(`${url}/version.json`, {
    redirect: 'manual',
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (status === 200) throw new Error(`${url} opens without a sign-in. Check Cloudflare Access.`);
  if (![302, 401, 403].includes(status)) {
    throw new Error(`Could not tell whether ${url} needs a sign-in: it answered ${status}`);
  }
}

async function cloudflare({ account, token, path, fetch = globalThis.fetch }) {
  const response = await fetch(`${API}/accounts/${account}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.success) {
    const reasons = (body.errors ?? []).map(({ message }) => message).join('; ');
    throw new Error(`Cloudflare answered ${response.status} ${reasons}`.trim());
  }
  return body;
}

export async function assertRollback({ tag, ...access }) {
  const { name } = config({ mode: 'production' }).worker;
  for (let page = 1, seen = 0; ; page += 1) {
    const path = `/workers/scripts/${name}/versions?page=${page}&per_page=100`;
    const { result, result_info: info } = await cloudflare({ ...access, path });
    if (result.items.some(({ annotations }) => annotations?.['workers/tag'] === tag)) return;
    seen += result.items.length;
    if (result.items.length === 0 || seen >= info.total_count) break;
  }
  throw new Error(`${tag} has never been on production, so it is not a rollback`);
}

/** In CI, cf takes an address from another Worker without asking. This asks first. */
export async function assertDomainFree({ worker, hostname, ...access }) {
  const path = `/workers/domains?hostname=${hostname}`;
  const { result } = await cloudflare({ ...access, path });
  const other = result.find((domain) => domain.hostname === hostname && domain.service !== worker);
  if (other) throw new Error(`${hostname} belongs to the Worker ${other.service}, not ${worker}`);
}

const required = (name) => {
  if (!process.env[name]) throw new Error(`${name} is not set. See docs/RUNBOOK.md, "Setup".`);
  return process.env[name];
};
const account = () => ({
  account: required('CLOUDFLARE_ACCOUNT_ID'),
  token: required('CLOUDFLARE_API_TOKEN'),
});
const site = (mode) => {
  const { name: worker, domains } = config({ mode }).worker;
  const hostname = domains[0];
  return { worker, hostname, url: `https://${hostname}` };
};
const qa = () => ({
  url: site('qa').url,
  access: { id: required('QA_ACCESS_CLIENT_ID'), secret: required('QA_ACCESS_CLIENT_SECRET') },
});

const COMMANDS = {
  promotable: () => assertPromotable({ ...qa(), version: readVersion('site') }),
  rollback: () => assertRollback({ ...account(), tag: required('TAG') }),
  domain: (mode) => assertDomainFree({ ...account(), ...site(mode) }),
  wait: (mode) =>
    waitForVersion({
      ...(mode === 'qa' ? qa() : { url: site(mode).url }),
      version: readVersion('site'),
    }),
  closed: () => assertClosed({ url: site('qa').url }),
};

if (import.meta.main) {
  const [command, ...args] = process.argv.slice(2);
  try {
    if (!Object.hasOwn(COMMANDS, command ?? '')) throw new Error(`Unknown command: ${command}`);
    await COMMANDS[command](...args);
    console.log(`OK: ${[command, ...args].join(' ')}`);
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  }
}
