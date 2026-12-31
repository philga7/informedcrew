// Checks the built site: the home page exists, and nothing in the output loads a
// script, font, style, image or embed from another host. Links people click are fine.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const dist = process.argv[2] ?? fileURLToPath(new URL('../dist', import.meta.url));

const SITE = 'https://informedcrew.com';
const TAG = /<([a-z][a-z0-9-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
const ATTRIBUTE = /([a-z][a-z0-9:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;
const COMMENT_OR_INLINE =
  /<!--[\s\S]*?-->|<(script|style)\b((?:"[^"]*"|'[^']*'|[^'">])*)>([\s\S]*?)<\/\1\s*>/gi;
const CSS_ADDRESS = /(?:url\(\s*["']?|["'])\s*((?:https?:)?\/\/[^"')\s]+)/gi;
const JS_ADDRESS = /["'`]\s*((?:https?:)?\/\/[^"'`\s]+)/gi;
const LOADING_ATTRIBUTES = ['src', 'srcset', 'imagesrcset', 'poster', 'data', 'xlink:href'];
const LOADING_HREF_TAGS = new Set(['base', 'image', 'feimage', 'use', 'script']);
// <link> types that only name a page. Every other type loads or connects to its address.
const NAMING_LINKS = new Set(['canonical', 'alternate', 'author', 'license', 'me']);
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const decode = (text) =>
  text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));?/gi, (_, hex, dec, name) =>
    name ? ENTITIES[name.toLowerCase()] : String.fromCodePoint(hex ? parseInt(hex, 16) : dec),
  );

/** True when a browser on this site would fetch `address` from another host. */
function isExternal(address) {
  // XML namespaces look like addresses, but nothing fetches them.
  if (address.startsWith('http://www.w3.org/')) return false;
  if (!URL.canParse(address, SITE)) return false;
  const url = new URL(address, SITE);
  return /^https?:$/.test(url.protocol) && url.origin !== SITE;
}

const cssUrls = (text) =>
  [...text.matchAll(CSS_ADDRESS)].map((match) => match[1]).filter(isExternal);
// Strict on purpose: any address on another host inside a script fails, even one that is
// only navigated to. Put outbound links in the HTML.
const jsUrls = (text) =>
  [...text.replaceAll('\\/', '/').matchAll(JS_ADDRESS)].map((match) => match[1]).filter(isExternal);

function parseAttributes(text) {
  const values = new Map();
  for (const [, name, a, b, c] of text.matchAll(ATTRIBUTE)) {
    // Browsers keep the first of a repeated attribute.
    const key = name.toLowerCase();
    if (!values.has(key)) values.set(key, decode(a ?? b ?? c));
  }
  return values;
}

function tagUrls(tag, attributes) {
  const values = parseAttributes(attributes);
  const addresses = LOADING_ATTRIBUTES.flatMap((name) => {
    const value = values.get(name) ?? '';
    return name.endsWith('srcset')
      ? value.split(',').map((item) => item.trim().split(/\s+/)[0])
      : [value];
  });
  const rels = (values.get('rel') ?? '').toLowerCase().split(/\s+/);
  const loadsHref =
    LOADING_HREF_TAGS.has(tag) || (tag === 'link' && !rels.every((rel) => NAMING_LINKS.has(rel)));
  if (loadsHref) addresses.push(values.get('href') ?? '');

  const handlers = [...values].filter(([name]) => name.startsWith('on'));
  return [
    ...addresses.filter(isExternal),
    ...cssUrls(values.get('style') ?? ''),
    ...handlers.flatMap(([, code]) => jsUrls(code)),
    ...htmlUrls(values.get('srcdoc') ?? ''),
  ];
}

function htmlUrls(text) {
  const found = [];
  const markup = text.replace(COMMENT_OR_INLINE, (_, tag, attributes, body) => {
    if (!tag) return '';
    const type = parseAttributes(attributes).get('type') ?? '';
    if (tag.toLowerCase() === 'style') found.push(...cssUrls(body));
    // JSON data, such as schema.org markup, is not run.
    else if (!/json$/i.test(type.trim())) found.push(...jsUrls(body));
    return `<${tag}${attributes}>`;
  });
  for (const [, tag, attributes] of markup.matchAll(TAG)) {
    found.push(...tagUrls(tag.toLowerCase(), attributes));
  }
  return found;
}

const SCANNERS = {
  '.html': htmlUrls,
  '.svg': htmlUrls,
  '.css': cssUrls,
  '.js': jsUrls,
  '.mjs': jsUrls,
};

const home = join(dist, 'index.html');
if (!existsSync(home) || statSync(home).size === 0) {
  console.error(`Build output has no home page: ${home}`);
  process.exit(1);
}

const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name));
const failures = files.flatMap((file) =>
  (SCANNERS[extname(file).toLowerCase()]?.(readFileSync(file, 'utf8')) ?? []).map(
    (url) => `- ${relative(dist, file)} loads ${url}`,
  ),
);
if (failures.length > 0) {
  console.error('Build output loads from other hosts. Serve these files from this site instead:');
  for (const failure of failures) console.error(failure);
  process.exit(1);
}
console.log(`Build output OK: ${files.length} file(s), nothing loaded from other hosts.`);
