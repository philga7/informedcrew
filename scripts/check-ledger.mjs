// Checks the Ledger copy in design/ledger/ against SOURCE.json, and that the site's styles use
// only its tokens and the site's own colors in design/site/tokens.css. With --dist it checks the built site instead. --root names another repo folder.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join, relative, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  astroProblems,
  cssProblems,
  htmlProblems,
  readSiteTokens,
  readTokens,
} from './ledger-styles.mjs';

const { values: options } = parseArgs({
  options: { root: { type: 'string' }, dist: { type: 'boolean', default: false } },
});
const root = options.root ?? fileURLToPath(new URL('..', import.meta.url));
const ledger = join(root, 'design/ledger');
const siteTokens = join(root, 'design/site/tokens.css');

const FONT_FILE = /\.(woff2?|ttf|otf|ttc|eot)$/i;
// Files that can hold styles this check has no reader for.
const UNREADABLE = /\.(scss|sass|less|styl|stylus|pcss|postcss|jsx|tsx|vue|svelte|mdx?)$/i;
const READERS = {
  '.css': cssProblems,
  '.astro': astroProblems,
  '.html': htmlProblems,
  '.svg': htmlProblems,
};

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const name = (file) => relative(root, file).split(sep).join('/');

/** Every entry under `dir` that is not a folder. */
const filesIn = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => !entry.isDirectory())
        .map((entry) => join(entry.parentPath, entry.name))
        .sort()
    : [];

function integrityProblems() {
  const record = join(ledger, 'SOURCE.json');
  let recorded;
  try {
    const { files } = JSON.parse(readFileSync(record, 'utf8'));
    recorded = new Map(files.map((file) => [join(ledger, file.path), file.sha256]));
  } catch (error) {
    return [`${name(record)}: cannot be read (${error.message})`];
  }
  const present = new Set(filesIn(ledger).filter((file) => file !== record));
  return [
    ...[...present]
      .filter((file) => !recorded.has(file))
      .map((file) => `${name(file)}: is not recorded in SOURCE.json`),
    ...[...recorded].flatMap(([file, expected]) => {
      if (!present.has(file)) return [`${name(file)}: is recorded in SOURCE.json but missing`];
      const actual = sha256(file);
      return actual === expected
        ? []
        : [`${name(file)}: sha256 is ${actual}, but SOURCE.json records ${expected}`];
    }),
  ];
}

async function styleProblems(files, contextFor) {
  const problems = [];
  for (const file of files) {
    const read = READERS[extname(file).toLowerCase()];
    if (!read) continue;
    const found = await read(readFileSync(file, 'utf8'), contextFor(file));
    problems.push(...found.map((problem) => `${name(file)}: ${problem}`));
  }
  return problems;
}

async function sourceProblems(tokens) {
  const files = [...filesIn(join(root, 'src')), ...filesIn(join(root, 'public'))];
  return [
    ...files
      .filter((file) => FONT_FILE.test(file))
      .map((file) => `${name(file)}: is a font file outside design/ledger/`),
    ...files
      .filter((file) => UNREADABLE.test(file))
      .map((file) => `${name(file)}: cannot be checked; use .astro and .css files`),
    ...(await styleProblems(files, () => tokens)),
  ];
}

async function buildProblems(tokens) {
  const dist = join(root, 'dist');
  const files = filesIn(dist);
  const ledgerFonts = new Set(
    filesIn(ledger)
      .filter((file) => FONT_FILE.test(file))
      .map(sha256),
  );
  const isLedgerFont = (file) => ledgerFonts.has(sha256(file));
  const fontsSeen = new Set();
  const contextFor = (from) => ({
    ...tokens,
    built: true,
    fontsSeen,
    checkFont(url) {
      if (/^([a-z][a-z0-9+.-]*:|[/\\]{2})/i.test(url)) return 'is not a file of this site';
      const path = decodeURI(url.split(/[?#]/)[0]);
      const file = path.startsWith('/') ? join(dist, path) : join(dirname(from), path);
      if (!files.includes(file)) return 'is missing from the build';
      return isLedgerFont(file) ? undefined : 'is not a Ledger font file';
    },
  });
  const problems = [
    ...files
      .filter((file) => FONT_FILE.test(file) && !isLedgerFont(file))
      .map((file) => `${name(file)}: is not a Ledger font file`),
    ...(await styleProblems(files, contextFor)),
  ];
  for (const [key, family] of tokens.families) {
    if (!fontsSeen.has(key)) problems.push(`dist/: does not serve the Ledger font "${family}"`);
  }
  return problems;
}

const problems = integrityProblems();
if (problems.length === 0) {
  const tokens = readTokens(readFileSync(join(ledger, 'tokens.css'), 'utf8'));
  if (existsSync(siteTokens)) {
    const site = readSiteTokens(readFileSync(siteTokens, 'utf8'), tokens);
    problems.push(...site.problems.map((problem) => `${name(siteTokens)}: ${problem}`));
    for (const [token, value] of site.tokens) tokens.tokens.set(token, value);
  }
  problems.push(...(await (options.dist ? buildProblems(tokens) : sourceProblems(tokens))));
}
if (problems.length > 0) {
  console.error(
    'Ledger check failed. The rules are in design/ledger/LEDGER.md and design/site/SITE.md.',
  );
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}
console.log(`Ledger OK: ${options.dist ? 'built output' : 'copy and site styles'}.`);
