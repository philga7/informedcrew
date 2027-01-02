import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');

const REQUIRED = [
  'LICENSE',
  'COPYRIGHT.md',
  'README.md',
  'AGENTS.md',
  'CLAUDE.md',
  '.gitignore',
  '.gitmessage',
  '.nvmrc',
  '.releaserc.json',
  'package.json',
  'package-lock.json',
  'astro.config.mjs',
  'eslint.config.mjs',
  '.prettierrc.json',
  'src/pages/index.astro',
  'design/site/tokens.css',
  'design/site/SITE.md',
  'scripts/check-pr-title.mjs',
  'scripts/check-dist.mjs',
  'scripts/check-ledger.mjs',
  'scripts/check-ledger-change.mjs',
  'scripts/ledger-styles.mjs',
  'docs/ROADMAP.md',
  'docs/VISION.md',
  'docs/DECISIONS.md',
  'docs/RUNBOOK.md',
  'docs/decisions/2026-12-30-setup.md',
  'docs/decisions/2026-12-31-scaffold-tooling.md',
  'docs/decisions/2026-12-31-ledger-copy.md',
  'docs/decisions/2027-01-01-rollout-homepage.md',
  '.github/workflows/ci.yml',
  '.github/workflows/pr-title.yml',
  '.github/workflows/release.yml',
  '.github/workflows/deploy-qa.yml',
  '.github/workflows/promote.yml',
  'cloudflare.config.ts',
  '.cursor/environment.json',
  '.cursor/skills/crew-ship-loop/SKILL.md',
  '.claude/skills/crew-ship-loop/SKILL.md',
];

// COPYRIGHT.md is byte for byte the file in philga7/informed-news at 95b9c02db0c504a8c6bba73dc167367ad8fe1b75.
// LICENSE differs from it only in the contact line, which names no email address.
const COPIED = {
  LICENSE: '2fcdac03662b59a912e5bff12e68be27793d8e4ac00f1fd0cdd368851acaf455',
  'COPYRIGHT.md': 'ea2f467f8bb5d5a6d01123dddbf447257007b9de3980cf0b25ccf8772e4108c8',
};

const SKIP = new Set(['.git', 'node_modules', 'dist', '.astro']);

function markdownFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (SKIP.has(entry.name) || entry.isSymbolicLink()) return [];
    if (entry.isDirectory()) return markdownFiles(path);
    return entry.name.endsWith('.md') ? [path] : [];
  });
}

/** Relative Markdown link targets outside fenced code blocks, without #anchors. */
function relativeLinks(text) {
  return [...text.replace(/```[\s\S]*?```/g, '').matchAll(/\]\(([^)\s]+)\)/g)]
    .map((match) => match[1])
    .filter((target) => !/^([a-z][a-z0-9+.-]*:|#|\/)/i.test(target))
    .map((target) => target.split('#')[0])
    .filter(Boolean);
}

/** The text of one `## heading` section. */
function section(text, heading) {
  const start = text.indexOf(`\n## ${heading}\n`);
  assert.notEqual(start, -1, `missing "## ${heading}"`);
  const end = text.indexOf('\n## ', start + 1);
  return text.slice(start, end === -1 ? undefined : end).trim();
}

describe('repo scaffold', () => {
  for (const path of REQUIRED) {
    it(`has ${path}`, () => {
      assert.ok(existsSync(join(root, path)), `${path} is missing`);
      assert.ok(statSync(join(root, path)).size > 0, `${path} is empty`);
    });
  }

  for (const [path, expected] of Object.entries(COPIED)) {
    it(`keeps ${path} at its approved text`, () => {
      const actual = createHash('sha256')
        .update(readFileSync(join(root, path)))
        .digest('hex');
      assert.equal(actual, expected);
    });
  }

  it('names no email address in LICENSE', () => {
    assert.doesNotMatch(read('LICENSE'), /@/);
  });

  it('uses npm as its only package manager', () => {
    for (const lockfile of ['bun.lock', 'bun.lockb', 'yarn.lock', 'pnpm-lock.yaml']) {
      assert.ok(!existsSync(join(root, lockfile)), `${lockfile} should not exist`);
    }
  });

  it('pins every dependency to an exact version', () => {
    const { dependencies = {}, devDependencies = {} } = JSON.parse(read('package.json'));
    for (const [name, version] of Object.entries({ ...dependencies, ...devDependencies })) {
      assert.match(
        version,
        /^(\d+\.\d+\.\d+|file:tools\/.+)$/,
        `${name} is not pinned: ${version}`,
      );
    }
  });
});

describe('docs', () => {
  it('has no broken relative links', () => {
    const broken = markdownFiles(root).flatMap((file) =>
      relativeLinks(readFileSync(file, 'utf8'))
        .filter((target) => !existsSync(resolve(dirname(file), decodeURI(target))))
        .map((target) => `${relative(root, file)} -> ${target}`),
    );
    assert.deepEqual(broken, []);
  });

  it('indexes every decision file in docs/DECISIONS.md', () => {
    const index = read('docs/DECISIONS.md');
    for (const file of readdirSync(join(root, 'docs/decisions'))) {
      assert.match(file, /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*\.md$/);
      assert.ok(index.includes(`](decisions/${file})`), `${file} is not in the index`);
    }
  });

  it('gives every decision a title, Decision, Why and What it rules out', () => {
    for (const file of readdirSync(join(root, 'docs/decisions'))) {
      const text = read(`docs/decisions/${file}`);
      assert.match(text, /^# .+ \(CREW-\d+(, CREW-\d+)*\)\n/, file);
      for (const part of ['**Decision:**', '**Why:**', '**What it rules out:**']) {
        assert.ok(text.includes(part), `${file} has no ${part}`);
      }
    }
  });

  it('carries the same repo rules in AGENTS.md and CLAUDE.md', () => {
    const rules = section(read('AGENTS.md'), 'Repo rules');
    assert.ok(rules.split('\n').filter((line) => line.startsWith('- ')).length >= 8);
    assert.equal(section(read('CLAUDE.md'), 'Repo rules'), rules);
  });
});
