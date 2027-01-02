import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import config from '../cloudflare.config.ts';
import {
  assertClosed,
  assertDomainFree,
  assertPromotable,
  assertRollback,
  servedVersion,
  waitForVersion,
} from '../scripts/deploy-guard.mjs';
import { filesSum, pack, unpack } from '../scripts/site-files.mjs';
import { isReleaseTag, tagCommit } from '../scripts/tag-commit.mjs';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');
const workflow = (name) => require('yaml').parse(read(`.github/workflows/${name}.yml`));
const steps = (flow) => Object.values(flow.jobs).flatMap((job) => job.steps);
const runs = (flow) => steps(flow).flatMap((step) => step.run ?? []);

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const FILES = 'f'.repeat(64);
/** What version.json says for a build of `commit`. */
const build = (commit, files = FILES) => ({ commit, files });
const reply =
  (body, status = 200) =>
  async () =>
    new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const QA = { url: 'https://qa.informedcrew.com' };

describe('Cloudflare config', () => {
  const worker = (mode) => config({ mode }).worker;

  it('names the two Workers, each with its own address only', () => {
    assert.equal(worker('qa').name, 'informedcrew-qa');
    assert.deepEqual(worker('qa').domains, ['qa.informedcrew.com']);
    assert.equal(worker('production').name, 'informedcrew');
    assert.deepEqual(worker('production').domains, ['informedcrew.com']);
  });

  it('refuses any other mode, so a deploy with no mode cannot reach production', () => {
    for (const mode of [undefined, 'development', 'prod']) assert.throws(() => config({ mode }));
  });

  it('serves files only: no script, bindings, routes, workers.dev or preview address', () => {
    for (const mode of ['qa', 'production']) {
      const { entrypoint, env, triggers, workersDev, previewUrls, assets } = worker(mode);
      assert.deepEqual([entrypoint, env, triggers], [undefined, undefined, undefined]);
      assert.deepEqual([workersDev, previewUrls], [false, false]);
      assert.equal(assets.notFoundHandling, 'none');
    }
  });
});

describe('public/_headers', () => {
  /** The headers of one `_headers` rule, by lower-case name. */
  const rule = (pattern) => {
    const lines = read('public/_headers').split('\n');
    const start = lines.indexOf(pattern);
    assert.notEqual(start, -1, `no rule for ${pattern}`);
    const end = lines.findIndex((line, index) => index > start && !/^\s+\S/.test(line));
    return Object.fromEntries(
      lines.slice(start + 1, end === -1 ? undefined : end).map((line) => {
        const [name, ...value] = line.trim().split(': ');
        return [name.toLowerCase(), value.join(': ')];
      }),
    );
  };

  it('sends the security headers on every address', () => {
    const headers = rule('/*');
    assert.equal(headers['x-frame-options'], 'DENY');
    assert.equal(headers['x-content-type-options'], 'nosniff');
    assert.ok(headers['referrer-policy']);
    assert.match(headers['strict-transport-security'], /^max-age=\d{8}$/);
    const policy = headers['content-security-policy'];
    assert.match(policy, /default-src 'none'/);
    assert.match(policy, /frame-ancestors 'none'/);
    assert.doesNotMatch(policy, /script-src|https?:|\*/);
  });

  it('hides QA, and only QA, from search engines', () => {
    assert.deepEqual(rule('https://qa.informedcrew.com/*'), { 'x-robots-tag': 'noindex' });
    assert.equal(read('public/_headers').match(/x-robots-tag/gi).length, 1);
  });

  it('caches hashed files for a year', () => {
    assert.match(rule('/_astro/*')['cache-control'], /max-age=31536000, immutable/);
  });
});

describe('site files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'crew-site-'));
  after(() => rmSync(dir, { recursive: true, force: true }));

  /** A packed site whose page says `page`, built from commit A. */
  const packed = (name, page = 'hello') => {
    const dist = join(dir, name, 'dist');
    mkdirSync(dist, { recursive: true });
    writeFileSync(join(dist, 'index.html'), page);
    const out = join(dir, name, 'release');
    return { out, sum: pack(dist, out, A), site: join(dir, name, 'site') };
  };

  it('unpacks the files it packed', () => {
    const { out, sum, site } = packed('same');
    assert.equal(unpack(out, site, A), sum);
    assert.equal(readFileSync(join(site, 'index.html'), 'utf8'), 'hello');
  });

  it('gives a changed file a different checksum', () => {
    assert.notEqual(packed('one', 'one').sum, packed('two', 'two').sum);
  });

  it('refuses a wrong checksum, missing files and another commit', () => {
    const changed = packed('changed');
    writeFileSync(join(changed.out, 'site.tar.gz'), 'something else');
    assert.throws(() => unpack(changed.out, changed.site, A), /checksum/);
    assert.throws(() => unpack(join(dir, 'nowhere'), join(dir, 'x'), A), /missing/);
    const { out, site } = packed('other');
    assert.throws(() => unpack(out, site, B), /built from/);
  });

  it('writes the commit and a checksum of the other files to version.json', () => {
    const { out, site } = packed('version');
    unpack(out, site, A);
    const { commit, files, ...rest } = JSON.parse(readFileSync(join(site, 'version.json'), 'utf8'));
    assert.deepEqual([commit, files, rest], [A, filesSum(site), {}]);
    writeFileSync(join(site, 'index.html'), 'changed');
    assert.notEqual(filesSum(site), files);
    assert.throws(() => pack(site, out, 'main'), /Not a full commit/);
  });
});

describe('promotion guard', () => {
  it('accepts release tags only', () => {
    for (const tag of ['v1.1.0', 'v10.20.30']) assert.ok(isReleaseTag(tag), tag);
    for (const tag of [
      '',
      undefined,
      '1.1.0',
      'v1.1',
      'v1.1.0-rc.1',
      'main',
      'v1.1.0; ls',
      'v1.1.0\n',
    ])
      assert.ok(!isReleaseTag(tag), String(tag));
  });

  it('finds the commit of a release on main, and of nothing else', () => {
    const repo = mkdtempSync(join(tmpdir(), 'crew-tags-'));
    const git = (...args) =>
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
        cwd: repo,
        encoding: 'utf8',
      }).trim();
    const commit = (subject) => git('commit', '-q', '--allow-empty', '-m', subject);
    try {
      git('init', '-q', '-b', 'main');
      commit('one');
      git('tag', 'v1.1.0');
      const released = git('rev-parse', 'HEAD');
      commit('two');
      git('checkout', '-q', '-b', 'side');
      commit('three');
      git('tag', 'v1.2.0');
      const options = { cwd: repo, main: 'main' };
      assert.equal(tagCommit('v1.1.0', options), released);
      assert.throws(() => tagCommit('v1.2.0', options), /not on main/);
      assert.throws(() => tagCommit('v9.9.9', options), /no release/);
      assert.throws(() => tagCommit('main', options), /Not a release tag/);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it('accepts a version QA is serving', async () => {
    await assertPromotable({ ...QA, version: build(A), fetch: reply(build(A)) });
  });

  it('refuses when QA serves another commit or cannot be read', async () => {
    const refuses = (fetch, why) =>
      assert.rejects(assertPromotable({ ...QA, version: build(A), fetch }), why);
    await refuses(reply(build(B)), /QA is serving/);
    await refuses(reply(build(A, 'e'.repeat(64))), /QA is serving/);
    await refuses(reply('sign in', 302), /could not read/i);
    await refuses(reply('<html>'), /could not read/i);
    await refuses(reply({}), /could not read/i);
    await refuses(async () => {
      throw new Error('offline');
    }, /could not read/i);
  });

  it('sends the QA sign-in only when it has one', async () => {
    const seen = [];
    const fetch = async (url, options) => {
      seen.push(options.headers);
      return new Response(JSON.stringify(build(A)));
    };
    await servedVersion({ ...QA, fetch, access: { id: 'i', secret: 's' } });
    await servedVersion({ ...QA, fetch });
    assert.deepEqual(seen, [{ 'CF-Access-Client-Id': 'i', 'CF-Access-Client-Secret': 's' }, {}]);
  });

  const versions = (...tags) => ({
    success: true,
    result: { items: tags.map((tag) => ({ annotations: { 'workers/tag': tag } })) },
    result_info: { page: 1, per_page: 100, total_count: tags.length },
  });
  const cloudflare = { account: 'acct', token: 't' };

  it('rolls back only to a version that was on production', async () => {
    const back = (tag, fetch) => assertRollback({ ...cloudflare, tag, fetch });
    await back('v1.1.0', reply(versions('v1.2.0', 'v1.1.0')));
    await assert.rejects(back('v1.3.0', reply(versions('v1.2.0'))), /never been on production/);
    await assert.rejects(back('v1.1.0', reply({ success: false }, 404)), /Cloudflare/);
  });

  it('looks through every page of versions', async () => {
    const pages = [versions('v1.2.0'), versions('v1.1.0')];
    const fetch = async (url) => {
      const page = Number(new URL(url).searchParams.get('page'));
      const body = pages[page - 1];
      body.result_info = { page, per_page: 1, total_count: 2 };
      return new Response(JSON.stringify(body));
    };
    await assertRollback({ ...cloudflare, tag: 'v1.1.0', fetch });
  });

  it('refuses an address that belongs to another Worker', async () => {
    const check = (result, status) =>
      assertDomainFree({
        ...cloudflare,
        worker: 'informedcrew',
        hostname: 'informedcrew.com',
        fetch: reply({ success: status === undefined, result }, status),
      });
    await check([]);
    await check([{ hostname: 'informedcrew.com', service: 'informedcrew' }]);
    await assert.rejects(
      check([{ hostname: 'informedcrew.com', service: 'kaiomen-web' }]),
      /kaiomen-web/,
    );
    await assert.rejects(check(null, 403), /Cloudflare/);
  });

  it('waits for a new deploy to answer, then gives up', async () => {
    const answers = [build(B), build(A)];
    const fetch = async () => new Response(JSON.stringify(answers.shift() ?? build(B)));
    await waitForVersion({ ...QA, version: build(A), fetch, tries: 3, delay: 0 });
    await assert.rejects(
      waitForVersion({ ...QA, version: build(A), fetch, tries: 2, delay: 0 }),
      /serving/,
    );
  });

  it('fails when QA opens without a sign-in', async () => {
    await assertClosed({ ...QA, fetch: reply('', 302) });
    await assertClosed({ ...QA, fetch: reply('', 403) });
    await assert.rejects(assertClosed({ ...QA, fetch: reply(build(A)) }), /without a sign-in/);
    await assert.rejects(assertClosed({ ...QA, fetch: reply('', 500) }), /could not tell/i);
  });
});

describe('keeping the built files', () => {
  it('packs and keeps the site after every check, on every CI run', () => {
    const { checks } = workflow('ci').jobs;
    const names = checks.steps.map((step) => step.run ?? step.uses);
    const build = names.indexOf('npm run build');
    assert.equal(
      names[build + 1],
      'node scripts/site-files.mjs pack dist release "$(git rev-parse HEAD)"',
    );
    const keep = checks.steps.at(-1);
    assert.match(keep.uses, /^actions\/upload-artifact@/);
    assert.equal(keep.with.name, 'site');
    assert.equal(keep.with.path, 'release/');
    assert.equal(keep.with['if-no-files-found'], 'error');
  });

  it('attaches the files CI tested to the GitHub Release', () => {
    const { release } = workflow('release').jobs;
    const names = release.steps.map((step) => step.run ?? step.uses);
    const download = release.steps.find(({ uses }) =>
      uses?.startsWith('actions/download-artifact@'),
    );
    assert.ok(names.indexOf(download.uses) < names.indexOf('npm run release'));
    assert.equal(download.with['run-id'], '${{ github.event.workflow_run.id }}');
    assert.equal(download.with.name, 'site');
    assert.equal(download.with.path, 'release');
    const [, options] = JSON.parse(read('.releaserc.json')).plugins.find(
      ([name]) => name === '@semantic-release/github',
    );
    assert.deepEqual(
      options.assets.map(({ path }) => path),
      ['release/site.tar.gz', 'release/site.tar.gz.sha256'],
    );
  });
});

describe('deploy workflows', () => {
  const qa = workflow('deploy-qa');
  const promote = workflow('promote');

  it('never build, and cannot start from a pull request or a push', () => {
    for (const flow of [qa, promote]) {
      for (const event of ['pull_request', 'pull_request_target', 'push', 'schedule'])
        assert.ok(!(event in flow.on), event);
      for (const run of runs(flow)) assert.doesNotMatch(run, /npm run build|astro build|cf build/);
    }
  });

  it('deploy one at a time and never cancel a running deploy', () => {
    // On the job, so a run with nothing to deploy cannot push out one that is waiting.
    assert.equal(qa.concurrency, undefined);
    assert.deepEqual(qa.jobs.deploy.concurrency, {
      group: 'deploy-qa',
      'cancel-in-progress': false,
    });
    assert.deepEqual(promote.concurrency, {
      group: 'deploy-production',
      'cancel-in-progress': false,
    });
  });

  it('put no workflow expression in any script', () => {
    for (const flow of [qa, promote]) {
      for (const run of runs(flow)) assert.doesNotMatch(run, /\$\{\{/);
    }
  });

  it('only read from GitHub', () => {
    for (const flow of [qa, promote]) {
      for (const permissions of [
        flow.permissions,
        ...Object.values(flow.jobs).map((job) => job.permissions ?? {}),
      ])
        for (const level of Object.values(permissions)) assert.equal(level, 'read');
    }
  });

  it('give secrets to single steps, never to a whole job or to the install', () => {
    for (const flow of [qa, promote]) {
      assert.doesNotMatch(JSON.stringify(flow.env ?? {}), /secrets\./);
      for (const job of Object.values(flow.jobs))
        assert.doesNotMatch(JSON.stringify(job.env ?? {}), /secrets\./);
      const install = steps(flow).find(({ run }) => run === 'npm ci');
      assert.equal(install.env, undefined);
    }
  });

  it('deploy QA from the CI run that started it, after a green push to main', () => {
    assert.deepEqual(qa.on.workflow_run, {
      workflows: [workflow('ci').name],
      types: ['completed'],
      branches: ['main'],
    });
    const condition = qa.jobs.plan.if.replace(/\s+/g, ' ');
    for (const part of [
      "workflow_run.conclusion == 'success'",
      "workflow_run.event == 'push'",
      "workflow_run.head_branch == 'main'",
    ])
      assert.ok(condition.includes(part), part);
    const download = steps(qa).find(({ uses }) => uses?.startsWith('actions/download-artifact@'));
    assert.equal(download.with['run-id'], '${{ github.event.workflow_run.id }}');
    assert.equal(qa.jobs.deploy.environment.name, 'qa');
    assert.ok(runs(qa).some((run) => /cf deploy site --mode qa /.test(run)));
    assert.ok(runs(qa).every((run) => !run.includes('--mode production')));
  });

  it('promote by hand only, from main, with the guard before the deploy', () => {
    assert.deepEqual(Object.keys(promote.on), ['workflow_dispatch']);
    assert.deepEqual(Object.keys(promote.on.workflow_dispatch.inputs), ['tag', 'rollback']);
    const { promote: job } = promote.jobs;
    assert.equal(job.environment.name, 'production');
    const scripts = job.steps.map((step) => step.run ?? '');
    const at = (pattern) => scripts.findIndex((run) => pattern.test(run));
    assert.match(scripts[0], /refs\/heads\/main/);
    const deploy = at(/cf deploy site --mode production /);
    assert.ok(deploy > 0);
    for (const guard of [/site-files\.mjs unpack/, /guard\.mjs promotable/, /guard\.mjs domain/]) {
      assert.ok(at(guard) !== -1 && at(guard) < deploy, String(guard));
    }
    assert.ok(at(/guard\.mjs wait/) > deploy);
    for (const step of job.steps) assert.equal(step['continue-on-error'], undefined);
  });

  it('skip the QA check only for a rollback, which has its own', () => {
    const conditional = promote.jobs.promote.steps.filter((step) => step.if);
    assert.deepEqual(
      conditional.map((step) => [step.if, step.run.match(/guard\.mjs (\w+)/)?.[1]]),
      [
        ['inputs.rollback != true', 'promotable'],
        ['inputs.rollback == true', 'rollback'],
      ],
    );
  });
});

describe('cf', () => {
  it('is installed at a pinned version and never fetched during a deploy', () => {
    assert.match(JSON.parse(read('package.json')).devDependencies.cf, /^\d+\.\d+\.\d+$/);
    for (const name of ['deploy-qa', 'promote']) {
      const deploys = runs(workflow(name)).filter((run) => run.includes('cf deploy'));
      assert.equal(deploys.length, 1);
      assert.match(deploys[0], /npx --no-install cf deploy/);
    }
  });

  it('accepts the site for both Workers without a Cloudflare sign-in', () => {
    const site = mkdtempSync(join(root, '.cloudflare-test-'));
    try {
      writeFileSync(join(site, 'index.html'), '<h1>Site</h1>');
      for (const [mode, name] of [
        ['qa', 'informedcrew-qa'],
        ['production', 'informedcrew'],
      ]) {
        const { PATH, HOME } = process.env;
        const args = ['--no-install', 'cf', 'deploy', site, '--mode', mode, '--dry-run'];
        const env = { PATH, HOME, CI: 'true', CF_SEND_TELEMETRY: 'false' };
        const run = spawnSync('npx', args, { cwd: root, env, encoding: 'utf8' });
        assert.equal(run.status, 0, run.stderr);
        const built = JSON.parse(read('.cloudflare/output/v1/workers/default/worker.config.json'));
        assert.equal(built.name, name);
      }
    } finally {
      rmSync(site, { recursive: true, force: true });
    }
  });
});
