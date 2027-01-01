import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const script = join(root, 'scripts/check-ledger.mjs');
const ledger = join(root, 'design/ledger');
const SITE = 'design/site/tokens.css';

/** Runs the check on a throwaway site: the real Ledger, `siteTokens` and `files`. */
function check(siteTokens, files, ...args) {
  const dir = mkdtempSync(join(tmpdir(), 'site-tokens-'));
  try {
    cpSync(ledger, join(dir, 'design/ledger'), { recursive: true });
    for (const font of args.includes('--dist') ? ['Geist', 'GeistMono'] : []) {
      cpSync(join(ledger, `${font}-Variable.woff2`), join(dir, `dist/${font}.woff2`));
    }
    for (const [name, text] of Object.entries({ [SITE]: siteTokens, ...files })) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
    }
    return spawnSync(process.execPath, [script, '--root', dir, ...args], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const TOKENS = '/* ours */ :root { --color-mint: #4cc38a; }';
const FACES = `@font-face{font-family:Geist;src:url(/Geist.woff2)}
  @font-face{font-family:Geist Mono;src:url(/GeistMono.woff2)}`;
const build = (css) => ({ 'dist/index.html': '<p>x</p>', 'dist/a.css': FACES + css });

describe('site tokens beside the Ledger', () => {
  it('accepts a site token in the source', () => {
    const { status, stderr } = check(TOKENS, {
      'src/a.css': 'a { color: var(--color-mint); background: var(--color-bg); }',
      'src/a.astro': '<svg><path stroke="var(--color-mint)" /></svg>',
    });
    assert.equal(status, 0, stderr);
  });

  it('accepts a site token in the build, at its own value', () => {
    const css = ':root{--color-mint:#4cc38a}a{color:var(--color-mint)}';
    const { status, stderr } = check(TOKENS, build(css), '--dist');
    assert.equal(status, 0, stderr);
  });

  const BAD_TOKENS = {
    'a redefined Ledger token': [':root { --color-bg: #000000; }', '--color-bg'],
    'a font': [":root { --font-display: 'Lora'; }", '--font-display'],
    'a radius': [':root { --radius-pill: 999px; }', '--radius-pill'],
    'a font or radius named as a color': [':root { --color-big: 12px; }', '--color-big'],
    'a hex color of five digits': [':root { --color-x: #fff00; }', '--color-x'],
    'a hex color of seven digits': [':root { --color-x: #ffffff0; }', '--color-x'],
    'a Ledger token hidden by an escape': [':root { --color-b\\67 : #ffffff; }', '--color-b'],
    'a token that points at another': [':root { --color-x: var(--color-bg); }', '--color-x'],
    'a font face': ["@font-face { font-family: 'X'; src: url(x.woff2); }", '@font-face'],
    'an import': ["@import './more.css';", '@import'],
    'a plain style': [':root { border-radius: 3px; }', 'border-radius'],
    'a token outside :root': ['a { --color-x: #ffffff; }', ':root'],
    'a nested rule': [':root { & a { --color-x: #ffffff; } }', ':root'],
    'a token defined twice': [':root { --color-x: #fff; --color-x: #000; }', '--color-x'],
    'text it cannot read': [':root { --color-x }', SITE],
  };
  for (const [name, [css, value]] of Object.entries(BAD_TOKENS)) {
    it(`rejects ${name} in the site tokens, in lint and in the build`, () => {
      for (const run of [check(css, {}), check(css, build(''), '--dist')]) {
        assert.equal(run.status, 1);
        assert.ok(run.stderr.includes(SITE), run.stderr);
        assert.ok(run.stderr.includes(value), run.stderr);
      }
    });
  }

  const BAD_STYLES = {
    'an undefined token': ['a { color: var(--color-nope); }', '--color-nope'],
    'the literal value of a site token': ['a { color: #4cc38a; }', '#4cc38a'],
    'a redefined site token': [':root { --color-mint: #ffffff; }', '--color-mint'],
  };
  for (const [name, [css, value]] of Object.entries(BAD_STYLES)) {
    it(`still rejects ${name}, in the source and in the build`, () => {
      for (const run of [
        check(TOKENS, { 'src/a.css': css }),
        check(TOKENS, build(css), '--dist'),
      ]) {
        assert.equal(run.status, 1);
        assert.ok(run.stderr.includes(value), run.stderr);
      }
    });
  }
});

describe("this site's tokens", () => {
  const read = (path) => readFileSync(join(root, path), 'utf8');

  it('are the seven Phil approved, each explained in SITE.md', () => {
    const tokens = [...read(SITE).matchAll(/^\s*(--[a-z-]+): (.+);$/gm)];
    assert.deepEqual(Object.fromEntries(tokens.map(([, name, value]) => [name, value])), {
      '--color-rollout': '#4cc38a',
      '--color-bug': '#f2705c',
      '--color-kaiomen': '#d4956a',
      '--color-kaiomen-bg': '#171614',
      '--color-kaiomen-dot': '#2b2824',
      '--color-kaiomen-text': '#cfc9bf',
      '--color-kaiomen-muted': '#a39e96',
    });
    const rules = read('design/site/SITE.md');
    for (const [, name] of tokens) assert.ok(rules.includes(`\`${name}\``), name);
  });
});
