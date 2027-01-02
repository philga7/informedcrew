import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');
const workflow = (name) => require('yaml').parse(read(`.github/workflows/${name}.yml`));
const runs = (job) => job.steps.map((step) => step.run).filter(Boolean);

describe('CI workflow', () => {
  it('is named CI and runs on pull requests to main and pushes to main', () => {
    const ci = workflow('ci');
    assert.equal(ci.name, 'CI');
    assert.deepEqual(ci.on, {
      pull_request: { branches: ['main'] },
      push: { branches: ['main'] },
    });
  });

  it('has read-only permissions, with no job widening them', () => {
    const ci = workflow('ci');
    assert.deepEqual(ci.permissions, { contents: 'read' });
    for (const job of Object.values(ci.jobs)) assert.equal(job.permissions, undefined);
  });

  it('cancels superseded pull request runs only', () => {
    const { concurrency } = workflow('ci');
    assert.equal(concurrency.group, 'ci-${{ github.event.pull_request.number || github.sha }}');
    assert.equal(concurrency['cancel-in-progress'], "${{ github.event_name == 'pull_request' }}");
  });

  it('installs from the lockfile, then lints, tests and builds with nothing skippable', () => {
    const { checks } = workflow('ci').jobs;
    assert.deepEqual(runs(checks), [
      'npm ci',
      'npm run lint',
      'npm test',
      'npm run build',
      'node scripts/site-files.mjs pack dist release "$(git rev-parse HEAD)"',
    ]);
    assert.equal(checks.if, undefined);
    for (const step of [checks, ...checks.steps]) {
      assert.equal(step['continue-on-error'], undefined);
      assert.equal(step.if, undefined);
    }
  });

  it('checks Ledger changes against the base commit on every run, with no added secret', () => {
    const { ledger } = workflow('ci').jobs;
    assert.deepEqual(runs(ledger), ['node scripts/check-ledger-change.mjs']);
    assert.equal(ledger.if, undefined);
    const checkout = ledger.steps.find(({ uses }) => uses?.startsWith('actions/checkout@'));
    assert.equal(checkout.with['fetch-depth'], 2);
    for (const step of [ledger, ...ledger.steps]) {
      assert.equal(step['continue-on-error'], undefined);
      assert.equal(step.if, undefined);
    }
    assert.doesNotMatch(read('.github/workflows/ci.yml'), /secrets\./);
  });

  it('exposes one CI check that needs every other job and always reports', () => {
    const { jobs } = workflow('ci');
    const { gate, ...others } = jobs;
    assert.equal(gate.name, 'CI');
    assert.equal(gate.if, 'always()');
    assert.deepEqual([...gate.needs].sort(), Object.keys(others).sort());
    for (const job of Object.values(others)) assert.notEqual(job.name, 'CI');
  });
});

describe('CI gate', () => {
  const { gate } = workflow('ci').jobs;
  const [step] = gate.steps;
  const run = (results) =>
    spawnSync('bash', ['-e', '-c', step.run], { env: { ...process.env, RESULTS: results } }).status;

  it('passes only when every job succeeded', () => {
    assert.equal(step.env.RESULTS, "${{ join(needs.*.result, ' ') }}");
    assert.equal(run('success'), 0);
    for (const result of ['failure', 'skipped', 'cancelled', 'success failure']) {
      assert.equal(run(result), 1, result);
    }
  });
});

describe('PR title workflow', () => {
  it('runs when a title can change', () => {
    assert.deepEqual(workflow('pr-title').on.pull_request.types, [
      'opened',
      'edited',
      'synchronize',
      'reopened',
    ]);
  });

  it('has a PR title job that reads the title from the environment only', () => {
    const { jobs } = workflow('pr-title');
    const [job, ...rest] = Object.values(jobs);
    assert.deepEqual(rest, []);
    assert.equal(job.name, 'PR title');
    const step = job.steps.find(({ run }) => run?.includes('check-pr-title.mjs'));
    assert.equal(step.env.PR_TITLE, '${{ github.event.pull_request.title }}');
    for (const run of runs(job)) assert.doesNotMatch(run, /\$\{\{/);
  });
});

describe('Release workflow', () => {
  it('waits for the CI workflow by its real name', () => {
    assert.deepEqual(workflow('release').on, {
      workflow_run: { workflows: [workflow('ci').name], types: ['completed'], branches: ['main'] },
    });
  });

  it('releases only after a successful CI run for a push to main', () => {
    const condition = workflow('release').jobs.release.if.replace(/\s+/g, ' ').trim();
    assert.equal(
      condition,
      "github.event.workflow_run.conclusion == 'success' && " +
        "github.event.workflow_run.event == 'push' && " +
        "github.event.workflow_run.head_branch == 'main'",
    );
  });

  it('checks out the exact commit CI tested, with full history', () => {
    const checkout = workflow('release').jobs.release.steps.find(({ uses }) =>
      uses?.startsWith('actions/checkout@'),
    );
    assert.equal(checkout.with.ref, '${{ github.event.workflow_run.head_sha }}');
    assert.equal(checkout.with['fetch-depth'], 0);
  });

  it('never runs two releases at once and never cancels one', () => {
    assert.deepEqual(workflow('release').concurrency, {
      group: 'release',
      'cancel-in-progress': false,
    });
  });

  it('runs the lockfile-pinned semantic-release and deploys nothing', () => {
    const { release } = workflow('release').jobs;
    assert.deepEqual(runs(release), ['npm ci', 'npm run release']);
    assert.equal(JSON.parse(read('package.json')).scripts.release, 'semantic-release');
  });
});

describe('Dependency updates', () => {
  it('opens weekly pull requests whose titles pass the PR title check', () => {
    const { updates } = require('yaml').parse(read('.github/dependabot.yml'));
    assert.deepEqual(updates.map((update) => update['package-ecosystem']).sort(), [
      'github-actions',
      'npm',
    ]);
    for (const update of updates) {
      assert.equal(update.schedule.interval, 'weekly');
      // Dependabot adds the colon after a prefix that ends with a parenthesis.
      const title = `${update['commit-message'].prefix}: bump astro from 1.0.0 to 1.0.1`;
      const script = join(root, 'scripts/check-pr-title.mjs');
      const env = { ...process.env, PR_TITLE: title };
      assert.equal(spawnSync(process.execPath, [script], { env }).status, 0, title);
    }
  });

  it('never installs the npm publishing plugin', async () => {
    const lock = JSON.parse(read('package-lock.json'));
    assert.equal(lock.packages['node_modules/npm'], undefined);
    await assert.rejects(import('@semantic-release/npm'), /npm publishing is off/);
  });
});

describe('Release config', () => {
  const plugins = () =>
    JSON.parse(read('.releaserc.json')).plugins.map((plugin) => [plugin].flat()[0]);

  it('releases from main with plugins that are installed and pinned', () => {
    assert.deepEqual(JSON.parse(read('.releaserc.json')).branches, ['main']);
    const { devDependencies } = JSON.parse(read('package.json'));
    for (const name of [...plugins(), 'semantic-release']) {
      assert.ok(devDependencies[name], `${name} is not a devDependency`);
      assert.ok(import.meta.resolve(name), `${name} does not resolve`);
    }
  });

  it('publishes tags and GitHub Releases only: no npm, no commits to main', () => {
    assert.ok(plugins().includes('@semantic-release/github'));
    for (const name of ['npm', 'git', 'changelog']) {
      assert.ok(!plugins().includes(`@semantic-release/${name}`), name);
    }
    assert.equal(JSON.parse(read('package.json')).private, true);
  });

  it('cuts the documented release for each type', async () => {
    const { analyzeCommits } = await import('@semantic-release/commit-analyzer');
    const [, options] = JSON.parse(read('.releaserc.json')).plugins.find(
      ([name]) => name === '@semantic-release/commit-analyzer',
    );
    const bump = (message) =>
      analyzeCommits(options, {
        cwd: root,
        commits: [{ hash: 'abc', message }],
        logger: { log() {} },
      });
    assert.equal(await bump('feat(CREW-1, CREW-2): add page'), 'minor');
    assert.equal(await bump('fix(CREW-1): fix page'), 'patch');
    assert.equal(await bump('perf(CREW-1): shrink page'), 'patch');
    assert.equal(await bump('revert(CREW-1): drop page'), 'patch');
    assert.equal(await bump('feat(CREW-1)!: replace page'), 'major');
    assert.equal(await bump('chore(CREW-1): scaffold repo'), null);
  });
});
