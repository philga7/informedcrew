import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/check-dist.mjs', import.meta.url));

/** Runs the check on a throwaway output folder holding `files`. */
function check(files) {
  const dir = mkdtempSync(join(tmpdir(), 'check-dist-'));
  try {
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
    }
    return spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const page = (body) => `<!doctype html><html><head>${body}</head><body></body></html>`;

describe('build output check', () => {
  it('accepts own files, outbound links and a canonical URL', () => {
    const { status, stderr } = check({
      'index.html': page(
        '<link rel="canonical" href="https://informedcrew.com/">' +
          '<link rel="sitemap" href="https://informedcrew.com/sitemap.xml">' +
          '<script type="application/ld+json">{"@context":"https://schema.org"}</script>' +
          '<!-- <script src="https://cdn.example/a.js"></script> -->' +
          '<link rel="stylesheet" href="/a.css"><script src="/a.js"></script>' +
          '<a href="https://news.informedcrew.com">News</a>',
      ),
      'a.css': '@font-face { src: url("/fonts/a.woff2") } a { background: url(data:image/png,x) }',
      'a.js': '// comment\nconst ns = "http://www.w3.org/2000/svg";',
    });
    assert.equal(status, 0, stderr);
  });

  it('rejects a missing output folder or home page', () => {
    const missing = spawnSync(process.execPath, [script, '/nonexistent'], { encoding: 'utf8' });
    for (const run of [missing, check({ 'about.html': page('') }), check({ 'index.html': '' })]) {
      assert.equal(run.status, 1);
      assert.match(run.stderr, /^Build output has no home page/);
    }
  });

  const EXTERNAL = {
    'an external script': '<script src="https://cdn.example/a.js"></script>',
    'a protocol-relative script': "<script async src='//cdn.example/a.js'></script>",
    'an unquoted script': '<script src=https://cdn.example/a.js></script>',
    'an external stylesheet': '<link href="https://fonts.example/css" rel="stylesheet">',
    'a font preconnect': '<link rel="preconnect" href="https://fonts.example">',
    'an embed': '<iframe src="https://video.example/1"></iframe>',
    'a tracking pixel': '<img src="https://pixel.example/1.gif">',
    'an external srcset': '<img srcset="/a.png 1x, https://cdn.example/a.png 2x">',
    'an inline external font': '<style>@font-face{src:url(https://f.example/a.woff2)}</style>',
    'an inline style attribute': '<p style="background:url(https://f.example/a.png)"></p>',
    'a preloaded image set':
      '<link rel="preload" as="image" imagesrcset="https://c.example/a.png 1x">',
    'an SVG image': '<svg><image href="https://c.example/a.png"/></svg>',
    'a CSS image set': '<style>a{background:image-set("https://c.example/a.png" 1x)}</style>',
    'an event handler': `<img src="/a.png" onerror="import('https://x.example/a.js')">`,
    'a framed document':
      '<iframe srcdoc="&lt;script src=&quot;//x.example/a.js&quot;&gt;"></iframe>',
    'an external base': '<base href="https://x.example/"><script src="a.js"></script>',
    'a backslash address': '<script src="/\\\\x.example/a.js"></script>',
    'a repeated src': '<script src="//x.example/a.js" src="/a.js"></script>',
    'an inline script that loads another':
      '<script>const s = document.createElement("script"); s.src = "https://x.example/a.js"</script>',
  };
  for (const [name, html] of Object.entries(EXTERNAL)) {
    it(`rejects ${name}`, () => {
      const { status, stderr } = check({ 'index.html': page(html) });
      assert.equal(status, 1);
      assert.match(stderr, /index\.html/);
    });
  }

  it('rejects external URLs in CSS and JavaScript files', () => {
    const css = check({ 'index.html': page(''), 'x/a.css': '@import "https://f.example/a.css";' });
    assert.equal(css.status, 1);
    assert.match(css.stderr, /x\/a\.css/);
    const js = check({ 'index.html': page(''), 'x/a.js': 'import("https://x.example/a.js")' });
    assert.equal(js.status, 1);
    assert.match(js.stderr, /x\/a\.js/);
  });
});
