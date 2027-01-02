// Keeps the files CI built so QA and production get those exact files.
//   node scripts/site-files.mjs pack dist release <commit>   writes version.json, site.tar.gz
//                                                            and its checksum
//   node scripts/site-files.mjs unpack release site <commit> checks both, then unpacks
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import process from 'node:process';

const ARCHIVE = 'site.tar.gz';
const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

/** One checksum over the name and content of every file in the site, except version.json. */
export function filesSum(site) {
  const sums = readdirSync(site, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => `${relative(site, path).split(sep).join('/')} ${sha256(path)}`)
    .filter((line) => !line.startsWith('version.json '))
    .sort();
  return createHash('sha256').update(sums.join('\n')).digest('hex');
}

/** What the site says it is: the commit it was built from and the checksum of its files. */
export const readVersion = (site) => JSON.parse(readFileSync(join(site, 'version.json'), 'utf8'));

/** Writes version.json, packs the site into `out` and returns the archive's checksum. */
export function pack(dist, out, commit) {
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error(`Not a full commit: ${commit}`);
  const version = { commit, files: filesSum(dist) };
  writeFileSync(join(dist, 'version.json'), `${JSON.stringify(version)}\n`);
  mkdirSync(out, { recursive: true });
  const archive = join(out, ARCHIVE);
  execFileSync('tar', ['-czf', archive, '-C', dist, '.']);
  const sum = sha256(archive);
  writeFileSync(`${archive}.sha256`, `${sum}  ${ARCHIVE}\n`);
  return sum;
}

/** Unpacks into `site` only if the checksum matches and the files were built from `commit`. */
export function unpack(from, site, commit) {
  const archive = join(from, ARCHIVE);
  for (const path of [archive, `${archive}.sha256`]) {
    if (!existsSync(path)) throw new Error(`The built files are missing: ${path}`);
  }
  const sum = sha256(archive);
  const expected = readFileSync(`${archive}.sha256`, 'utf8').split(/\s/)[0];
  if (sum !== expected) throw new Error(`Wrong checksum: expected ${expected}, got ${sum}`);
  mkdirSync(site, { recursive: true });
  execFileSync('tar', ['-xzf', archive, '-C', site]);
  const built = readVersion(site);
  if (!commit || built.commit !== commit) {
    throw new Error(`These files were built from ${built.commit}, not ${commit}`);
  }
  if (built.files !== filesSum(site)) throw new Error('version.json does not match the files');
  return sum;
}

if (import.meta.main) {
  const [command, ...args] = process.argv.slice(2);
  try {
    if (command === 'pack') console.log(`Packed the site: sha256 ${pack(...args)}`);
    else if (command === 'unpack') console.log(`Files OK: sha256 ${unpack(...args)}`);
    else throw new Error(`Unknown command: ${command}`);
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  }
}
