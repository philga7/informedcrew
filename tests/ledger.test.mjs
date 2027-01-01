import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const ledger = join(root, 'design/ledger');
const checkLedger = join(root, 'scripts/check-ledger.mjs');
const checkChange = join(root, 'scripts/check-ledger-change.mjs');
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const source = () => JSON.parse(readFileSync(join(ledger, 'SOURCE.json'), 'utf8'));

function write(dir, files) {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
}

/** Calls `use` with a throwaway folder that holds a copy of the real Ledger. */
function withLedger(use) {
  const dir = mkdtempSync(join(tmpdir(), 'ledger-'));
  try {
    cpSync(ledger, join(dir, 'design/ledger'), { recursive: true });
    return use(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const run = (...args) => spawnSync(process.execPath, [checkLedger, ...args], { encoding: 'utf8' });

/** Runs the source check on a site made of `files`. */
const checkSite = (files) =>
  withLedger((dir) => {
    write(dir, files);
    return run('--root', dir);
  });

describe('Ledger copy', () => {
  const COPIED = {
    'Geist-Variable.woff2': '3626eba547294501c8a4d662c7d9ea3b49734409a4c5a1ccf12fa86429b1687e',
    'GeistMono-Variable.woff2': '5d93ee62680bbec1abc5405c2658311f9396f6f9a821ef8551ec463887e600d4',
    'OFL.txt': '930853ee1daa68554d9e35c8a9175affb74f699fad9a5da6ee5ebe76379d9137',
  };

  it('has every required file, each matching SOURCE.json', () => {
    const files = new Map(source().files.map((file) => [file.path, file]));
    assert.deepEqual(
      [...files.keys()].sort(),
      [...Object.keys(COPIED), 'LEDGER.md', 'tokens.css'].sort(),
    );
    for (const [path, file] of files) {
      assert.equal(sha256(readFileSync(join(ledger, path))), file.sha256, path);
    }
  });

  it('holds the informed-news fonts and license byte for byte', () => {
    for (const [path, hash] of Object.entries(COPIED)) {
      assert.equal(sha256(readFileSync(join(ledger, path))), hash, path);
    }
  });

  it('records the upstream repo, commit, files and the mapping between them', () => {
    const { upstream, copiedOn, files } = source();
    assert.equal(upstream.repo, 'philga7/informed-news');
    assert.match(upstream.commit, /^[0-9a-f]{40}$/);
    assert.match(copiedOn, /^\d{4}-\d{2}-\d{2}$/);
    const paths = upstream.files.map((file) => file.path);
    for (const file of upstream.files) assert.match(file.sha256, /^[0-9a-f]{64}$/, file.path);
    for (const file of files) {
      assert.ok(file.upstreamPaths.length > 0, `${file.path} names no upstream file`);
      for (const path of file.upstreamPaths) assert.ok(paths.includes(path), path);
    }
    for (const path of paths) {
      assert.ok(
        files.some((file) => file.upstreamPaths.includes(path)),
        `${path} maps to no local file`,
      );
    }
  });

  it('describes every token in LEDGER.md', () => {
    const rules = readFileSync(join(ledger, 'LEDGER.md'), 'utf8');
    const css = readFileSync(join(ledger, 'tokens.css'), 'utf8');
    const tokens = [...css.matchAll(/^\s*(--[a-z0-9-]+):/gm)].map((match) => match[1]);
    assert.ok(tokens.length > 25);
    for (const token of tokens) assert.ok(rules.includes(`\`${token}\``), token);
  });
});

describe('Ledger integrity check', () => {
  const broken = (change) =>
    withLedger((dir) => {
      change(join(dir, 'design/ledger'));
      return run('--root', dir);
    });

  it('passes on this repo', () => {
    const { status, stderr } = run();
    assert.equal(status, 0, stderr);
  });

  it('rejects a changed file', () => {
    const { status, stderr } = broken((dir) => write(dir, { 'OFL.txt': 'changed' }));
    assert.equal(status, 1);
    assert.match(stderr, /design\/ledger\/OFL\.txt/);
  });

  it('rejects a missing file', () => {
    const { status, stderr } = broken((dir) => rmSync(join(dir, 'LEDGER.md')));
    assert.equal(status, 1);
    assert.match(stderr, /design\/ledger\/LEDGER\.md/);
  });

  it('rejects an unrecorded file, in a subfolder too', () => {
    const { status, stderr } = broken((dir) => write(dir, { 'extra/notes.md': 'x' }));
    assert.equal(status, 1);
    assert.match(stderr, /design\/ledger\/extra\/notes\.md/);
  });

  it('rejects a missing or unreadable SOURCE.json', () => {
    for (const change of [
      (dir) => rmSync(join(dir, 'SOURCE.json')),
      (dir) => write(dir, { 'SOURCE.json': '{' }),
    ]) {
      const { status, stderr } = broken(change);
      assert.equal(status, 1);
      assert.match(stderr, /SOURCE\.json/);
    }
  });
});

const astro = (body) => `---\nconst tone = 'x';\n---\n${body}\n`;

describe('site style check', () => {
  it('accepts styles made of Ledger tokens', () => {
    const { status, stderr } = checkSite({
      'src/a.css': `@import '../design/ledger/tokens.css';
        a { color: inherit; background: transparent; border: var(--border-line) currentColor; }
        a:hover { color: var(--color-accent); border-radius: var(--radius-panel) 0; }
        b { font: 600 var(--text-body) / 1.5 var(--font-mono); border: 0; animation: red 1s; }
        @supports (color: red) { b { all: inherit; } }
        #fade { font-family: var(--font-sans); grid-area: tan; }`,
      'src/a.astro': astro(`<!-- <p style="color: red"> -->
        <p style="color: var(--color-muted)" class={tone}>red #fff</p>
        <svg fill="none"><path fill="currentColor" stroke="var(--color-rule)" /></svg>
        <style>p { color: var(--color-text); }</style>`),
      'public/b.css': 'p { padding: 3px; }',
    });
    assert.equal(status, 0, stderr);
  });

  const BAD_CSS = {
    'a literal hex color': ['a { color: #ededed; }', '#ededed'],
    'a hex color in a shorthand': ['a { border: 1px solid #242428; }', '#242428'],
    'a color function': ['a { color: rgb(1 2 3); }', 'rgb'],
    'a mixed color': ['a { color: color-mix(in srgb, red, blue); }', 'color-mix'],
    'a named color': ['a { background: RebeccaPurple; }', 'RebeccaPurple'],
    'a system color': ['a { color: CanvasText; }', 'CanvasText'],
    'a color inside a gradient': ['a { background: linear-gradient(red, tan); }', 'red'],
    'a color as a fallback': ['a { color: var(--color-text, red); }', 'red'],
    'a color in a custom property': ['a { --mine: #fff; }', '#fff'],
    'a color in a nested rule': ['a { &:hover { color: #fff; } }', '#fff'],
    'a color in a media query': ['@media print { a { color: black; } }', 'black'],
    'a font that is not in the Ledger': ['a { font-family: Arial, sans-serif; }', 'Arial'],
    'a literal Ledger font': ["a { font-family: 'Geist'; }", 'Geist'],
    'a font shorthand': ['a { font: 12px Arial; }', 'Arial'],
    'a system font shorthand': ['a { font: caption; }', 'caption'],
    'an undefined token': ['a { color: var(--color-nope); }', '--color-nope'],
    'a token of the wrong kind': ['a { border-radius: var(--space-heading); }', '--space-heading'],
    'a redefined token': [':root { --color-bg: var(--color-panel); }', '--color-bg'],
    'a literal radius': ['a { border-radius: 10px; }', '10px'],
    'an unknown radius': ['a { border-radius: 50%; }', '50%'],
    'a single corner radius': ['a { border-top-left-radius: 3px; }', '3px'],
    'a logical corner radius': ['a { border-end-start-radius: 3px; }', '3px'],
    'a prefixed radius': ['a { -webkit-border-radius: 3px; }', '3px'],
    'a calculated radius': ['a { border-radius: calc(var(--radius-chip) * 9); }', 'calc'],
    'a font face': ["@font-face { font-family: 'X'; src: url('/x.woff2'); }", '@font-face'],
    'a CDN font import': ["@import 'https://fonts.example/css';", 'fonts.example'],
    'a CDN font import by url()': ['@import url(//fonts.example/css);', 'fonts.example'],
    'a font package import': ["@import '@fontsource/inter/index.css';", '@fontsource/inter'],
    'an embedded image': ['a { background: url("data:image/svg+xml,%3Csvg/%3E"); }', 'data:'],
    'a reset to browser styles': ['a { all: initial; }', 'initial'],
    'an escaped name': ['a { c\\6f lor: \\72 ed; }', 'escape'],
    'a style it cannot read': ['a { color: #ff; : }', 'src/a.css'],
  };
  for (const [name, [css, value]] of Object.entries(BAD_CSS)) {
    it(`rejects ${name}`, () => {
      const { status, stderr } = checkSite({ 'src/a.css': css });
      assert.equal(status, 1);
      assert.match(stderr, /src\/a\.css/);
      assert.ok(stderr.includes(value), stderr);
    });
  }

  const BAD_ASTRO = {
    'an Astro style block': ['<style>p { color: #fff; }</style>', '#fff'],
    'a global Astro style block': ['<style is:global>p { font-family: Inter; }</style>', 'Inter'],
    'a radius in a style block': ['<style>p { border-radius: 4px; }</style>', '4px'],
    'an undefined token in a style block': ['<style>p { color: var(--x); }</style>', '--x'],
    'an inline style': ['<p style="color: red">x</p>', 'red'],
    'an inline font': ['<p style="font-family: Inter">x</p>', 'Inter'],
    'an inline radius': ['<p style="border-radius: 9px">x</p>', '9px'],
    'an inline redefined token': ['<p style="--color-bg: inherit">x</p>', '--color-bg'],
    'an inline style in an expression': ['{tone && <p style={"color: red"}>x</p>}', 'red'],
    'an inline style built in code': ['<p style={`color: ${tone}`}>x</p>', 'style'],
    'an inline style object': ["<p style={{ color: 'red' }}>x</p>", 'style'],
    'variables passed into a style': ['<style define:vars={{ tone }}>p { margin: 0; }</style>', ''],
    'another style language': ['<style lang="scss">p { margin: 0; }</style>', 'scss'],
    'an SVG fill': ['<svg><path fill="#fff" /></svg>', '#fff'],
    'an SVG stroke': ['<svg><path stroke="red" /></svg>', 'red'],
    'an SVG gradient stop': ['<svg><stop stop-color="rgb(1,2,3)" /></svg>', 'rgb'],
    'an SVG fill built in code': ['<svg><path fill={tone} /></svg>', 'fill'],
    'an SVG font': ['<svg><text font-family="Arial">x</text></svg>', 'Arial'],
  };
  for (const [name, [body, value]] of Object.entries(BAD_ASTRO)) {
    it(`rejects ${name}`, () => {
      const { status, stderr } = checkSite({ 'src/pages/a.astro': astro(body) });
      assert.equal(status, 1);
      assert.match(stderr, /src\/pages\/a\.astro/);
      assert.ok(stderr.includes(value), stderr);
    });
  }

  it('checks published CSS, HTML and SVG files', () => {
    for (const [name, text] of Object.entries({
      'public/a.css': 'a { color: red; }',
      'public/a.html': '<p style="color: red">{x</p>',
      'public/a.svg': '<svg xmlns="http://www.w3.org/2000/svg"><path fill="red"/></svg>',
    })) {
      const { status, stderr } = checkSite({ [name]: text });
      assert.equal(status, 1, name);
      assert.ok(stderr.includes(name) && stderr.includes('red'), stderr);
    }
  });

  it('rejects another font file and style files it cannot check', () => {
    for (const name of ['public/fonts/x.woff2', 'src/x.TTF', 'src/x.scss', 'src/x.svelte']) {
      const { status, stderr } = checkSite({ [name]: 'x' });
      assert.equal(status, 1, name);
      assert.ok(stderr.includes(name), stderr);
    }
  });
});

describe('built style check', () => {
  const FACES = `@font-face{font-family:Geist;src:url(/_astro/g.woff2)format("woff2")}
    @font-face{font-family:Geist Mono;src:url(./m.woff2)format("woff2")}`;
  const css = `${FACES}:root{--color-bg:#0A0A0B;--space-chip:1px 5px}a{color:var(--color-bg);background:#0000}`;

  const checkBuild = (files, fonts = true) =>
    withLedger((dir) => {
      const copy = (from, to) => cpSync(join(ledger, from), join(dir, 'dist/_astro', to));
      if (fonts) {
        copy('Geist-Variable.woff2', 'g.woff2');
        copy('GeistMono-Variable.woff2', 'm.woff2');
      }
      write(join(dir, 'dist'), { 'index.html': '<p>{x</p>', '_astro/a.css': css, ...files });
      return run('--root', dir, '--dist');
    });

  it('accepts minified Ledger output', () => {
    const { status, stderr } = checkBuild({});
    assert.equal(status, 0, stderr);
  });

  const BAD = {
    'a literal color': [{ '_astro/b.css': 'a{color:#fff}' }, '#fff'],
    'a changed token value': [{ '_astro/b.css': ':root{--color-bg:#0b0b0b}' }, '--color-bg'],
    'a color in a page style': [{ 'index.html': '<style>a{color:red}</style>' }, 'red'],
    'an inline style': [{ 'index.html': '<p style="border-radius:3px">' }, '3px'],
    'another font family': [
      { '_astro/b.css': '@font-face{font-family:Inter;src:url(g.woff2)}' },
      'Inter',
    ],
    'an external font': [
      { '_astro/b.css': '@font-face{font-family:Geist;src:url(https://f.example/g.woff2)}' },
      'f.example',
    ],
    'an inlined font': [
      { '_astro/b.css': '@font-face{font-family:Geist;src:url(data:font/woff2;base64,AA)}' },
      'data:',
    ],
    'an altered font file': [{ '_astro/m.woff2': 'x' }, 'm.woff2'],
    'an extra font file': [{ 'x.otf': 'x' }, 'x.otf'],
    'a build without the Ledger fonts': [{ '_astro/a.css': 'a{margin:0}' }, 'Geist'],
  };
  for (const [name, [files, value]] of Object.entries(BAD)) {
    it(`rejects ${name}`, () => {
      const { status, stderr } = checkBuild(files);
      assert.equal(status, 1);
      assert.ok(stderr.includes(value), stderr);
    });
  }

  it('rejects a font face whose file is missing', () => {
    const { status, stderr } = checkBuild({}, false);
    assert.equal(status, 1);
    assert.match(stderr, /g\.woff2/);
  });
});

describe('Ledger change check', () => {
  const OLD = 'a'.repeat(40);
  const NEW = 'b'.repeat(40);
  const record = (commit, repo = 'philga7/informed-news') =>
    JSON.stringify({ upstream: { repo, commit } });
  // What the stand-in for the GitHub API answers, by "base...head".
  let answers;
  let server;
  let api;
  before(async () => {
    server = createServer((request, response) => {
      const status = answers[request.url.match(/\/compare\/([^?]+)/)?.[1]];
      const known = request.url.startsWith('/repos/philga7/informed-news/') && status;
      response.writeHead(known ? 200 : 404, { 'content-type': 'application/json' });
      response.end(JSON.stringify(known ? { status } : { message: 'Not Found' }));
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    api = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => server.close());

  /** Commits `base`, then `head` on top of it, and runs the check there. */
  async function change(base, head, replies = {}, url = api) {
    answers = replies;
    const dir = mkdtempSync(join(tmpdir(), 'ledger-change-'));
    const git = (...args) => {
      const identity = ['-c', 'user.name=t', '-c', 'user.email=t@example.com'];
      const options = ['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null'];
      const result = spawnSync('git', [...identity, ...options, ...args], { cwd: dir });
      assert.equal(result.status, 0, String(result.stderr));
    };
    try {
      git('init', '-q');
      for (const files of [base, head]) {
        rmSync(join(dir, 'design'), { recursive: true, force: true });
        write(dir, files);
        git('add', '-A');
        git('commit', '-q', '--allow-empty', '-m', 'x');
      }
      const env = { PATH: process.env.PATH, GITHUB_API_URL: url };
      const child = spawn(process.execPath, [checkChange], { cwd: dir, env });
      let output = '';
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (d) => (output += d));
      const status = await new Promise((done) => child.on('close', done));
      return { status, output };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  const at = (commit, tokens = 'x', repo) => ({
    'design/ledger/SOURCE.json': record(commit, repo),
    'design/ledger/tokens.css': tokens,
  });
  const onMain = { [`${NEW}...main`]: 'ahead', [`${OLD}...main`]: 'ahead' };

  it('passes when the Ledger did not change, without asking GitHub', async () => {
    const { status, output } = await change(at(OLD), { ...at(OLD), 'a.txt': 'x' });
    assert.equal(status, 0, output);
  });

  it('passes the first addition', async () => {
    const { status, output } = await change({ 'a.txt': 'x' }, at(OLD), onMain);
    assert.equal(status, 0, output);
  });

  it('passes a refresh from a newer commit', async () => {
    const replies = { ...onMain, [`${OLD}...${NEW}`]: 'ahead' };
    const { status, output } = await change(at(OLD), at(NEW, 'y'), replies);
    assert.equal(status, 0, output);
  });

  it('blocks a changed file when SOURCE.json did not change', async () => {
    const { status, output } = await change(at(OLD), at(OLD, 'y'), onMain);
    assert.equal(status, 1);
    assert.match(output, /BLOCKED[\s\S]*design\/ledger\/tokens\.css/);
  });

  it('blocks a SOURCE.json that changed but names the same commit', async () => {
    const head = { ...at(OLD, 'y'), 'design/ledger/SOURCE.json': `${record(OLD)}\n` };
    const { status, output } = await change(at(OLD), head, onMain);
    assert.equal(status, 1);
    assert.match(output, new RegExp(`BLOCKED[\\s\\S]*${OLD}`));
  });

  it('blocks an older or unrelated commit', async () => {
    for (const answer of ['behind', 'diverged', 'identical']) {
      const replies = { ...onMain, [`${OLD}...${NEW}`]: answer };
      const { status, output } = await change(at(OLD), at(NEW, 'y'), replies);
      assert.equal(status, 1, answer);
      assert.match(output, new RegExp(`BLOCKED[\\s\\S]*${NEW}`));
    }
  });

  it('blocks a commit that is not on informed-news main', async () => {
    const replies = { [`${OLD}...${NEW}`]: 'ahead', [`${NEW}...main`]: 'diverged' };
    const { status, output } = await change(at(OLD), at(NEW, 'y'), replies);
    assert.equal(status, 1);
    assert.match(output, /BLOCKED[\s\S]*not on informed-news main/);
  });

  it('blocks another source repo, a malformed commit and a removed Ledger', async () => {
    for (const head of [
      at(NEW, 'y', 'someone/else'),
      at('main', 'y'),
      { 'a.txt': 'x' },
      { 'design/ledger/SOURCE.json': '{' },
    ]) {
      const { status, output } = await change(at(OLD), head, onMain);
      assert.equal(status, 1);
      assert.match(output, /BLOCKED/);
    }
  });

  it('fails closed when GitHub does not know or does not answer', async () => {
    const unknown = await change(at(OLD), at(NEW, 'y'), {});
    const offline = await change(at(OLD), at(NEW, 'y'), {}, 'http://127.0.0.1:1');
    for (const { status, output } of [unknown, offline]) {
      assert.equal(status, 1);
      assert.match(output, /BLOCKED[\s\S]*could not/i);
    }
  });
});

describe('this repo', () => {
  it('states the Ledger ownership rule for agents and the ship loop', () => {
    const rule =
      "informed-news owns the Ledger. Never edit philga7/informed-news; propose Ledger changes to its owner through Phil. A refresh is a normal ticket and PR. A PR that changes `design/ledger/` without a matching `SOURCE.json` update from a newer informed-news commit is BLOCKED until Phil decides. Every UI change follows `design/ledger/tokens.css`, `design/ledger/LEDGER.md` and `design/ledger/SOURCE.json`, plus this site's own `design/site/tokens.css` and `design/site/SITE.md`, and includes a side-by-side check against news.informedcrew.com at 390 and 1280 px wide.";
    for (const path of ['AGENTS.md', 'CLAUDE.md', '.cursor/skills/crew-ship-loop/SKILL.md']) {
      assert.ok(readFileSync(join(root, path), 'utf8').includes(rule), path);
    }
  });

  it('keeps one copy of the fonts', () => {
    assert.ok(!existsSync(join(root, 'public/fonts')));
  });
});
