import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';

const root = fileURLToPath(new URL('..', import.meta.url));

describe('built home page', () => {
  let out;
  let html;
  let elements;
  before(() => {
    out = mkdtempSync(join(tmpdir(), 'home-page-'));
    const astro = join(root, 'node_modules/astro/bin/astro.mjs');
    const env = { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' };
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      [astro, 'build', '--outDir', out],
      { cwd: root, env, encoding: 'utf8' },
    );
    assert.equal(status, 0, stdout + stderr);
    html = readFileSync(join(out, 'index.html'), 'utf8');
    elements = [];
    const visit = (node) => {
      if (node.tagName) elements.push(node);
      node.childNodes?.forEach(visit);
    };
    visit(parse(html));
  });
  after(() => rmSync(out, { recursive: true, force: true }));

  const text = (node) =>
    node.nodeName === '#text' ? node.value : (node.childNodes ?? []).map(text).join('');
  const words = (node) => text(node).replace(/\s+/g, ' ').trim();
  const attribute = (node, name) => node.attrs.find((item) => item.name === name)?.value;
  const all = (...tags) => elements.filter((node) => tags.includes(node.tagName));
  const withClass = (name) =>
    elements.filter((node) => attribute(node, 'class')?.split(' ').includes(name));

  it('has the headline and its sections in order', () => {
    assert.deepEqual(
      all('h1', 'h2', 'h3').map((node) => [node.tagName, words(node)]),
      [
        ['h1', "Before anything ships, I make sure it's a go."],
        ['h2', 'Kaiomen'],
        ['h2', 'Informed News'],
        ['h2', 'Philip Clapper, in full production'],
      ],
    );
  });

  it('shows the three figures', () => {
    assert.deepEqual(all('li').map(words), [
      '2,000+ production deployments, from build reception to live',
      '15 days to stand up an entire iOS + Android release process',
      '20 years of test automation and release management',
    ]);
  });

  it('links only where Phil approved', () => {
    const links = all('a').map((node) => [words(node), attribute(node, 'href')]);
    assert.deepEqual(links, [
      ['Informed Crew', '/'],
      ['Kaiomen', '#kaiomen'],
      ['Informed News', '#news'],
      ['Philip Clapper', '#philip'],
      ['Sign in to News', 'https://news.informedcrew.com'],
      ["See what's rolling out", '#kaiomen'],
      ['Open Informed News', 'https://news.informedcrew.com'],
      ['Read the full changelog', 'https://claude.ai/artifact/19TJdjnpNptyFUoPjvycNb'],
      ['GitHub', 'https://github.com/philga7'],
      ['LinkedIn', 'https://www.linkedin.com/in/qareleasemanager/'],
    ]);
    const ids = new Set(elements.map((node) => attribute(node, 'id')));
    for (const [, href] of links) {
      if (href.startsWith('#')) assert.ok(ids.has(href.slice(1)), href);
    }
  });

  it('describes each dot field and draws one bug', () => {
    const labels = all('svg')
      .filter((node) => attribute(node, 'role') === 'img')
      .map((node) => attribute(node, 'aria-label'));
    assert.equal(labels.length, 3);
    for (const label of labels) assert.ok(label.length > 10 && label.length < 150, label);
    assert.equal(withClass('bug').length, 1);
  });

  it('has no script, form, email address or animation', () => {
    assert.deepEqual(all('script', 'form', 'input', 'iframe', 'animate').map(words), []);
    assert.doesNotMatch(html, /mailto:|[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
  });
});
