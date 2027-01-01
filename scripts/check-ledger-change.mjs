// Blocks a change to design/ledger/ that does not come from a newer informed-news commit.
// Compares HEAD with its first parent: for a pull request that is the base branch, because CI
// checks out the merge commit. Pass another base as the only argument.
import { spawnSync } from 'node:child_process';
import process from 'node:process';

const REPO = 'philga7/informed-news';
const FOLDER = 'design/ledger';
const RECORD = `${FOLDER}/SOURCE.json`;
const base = process.argv[2] ?? 'HEAD^1';
const api = process.env.GITHUB_API_URL ?? 'https://api.github.com';

class Blocked extends Error {}

function git(...args) {
  const { status, stdout, stderr } = spawnSync('git', args, { encoding: 'utf8' });
  if (status !== 0) throw new Blocked(`could not run git ${args.join(' ')}: ${stderr}`);
  return stdout;
}

/** The informed-news commit recorded at `ref`. */
function sourceCommit(ref) {
  let upstream;
  try {
    ({ upstream } = JSON.parse(git('show', `${ref}:${RECORD}`)));
  } catch (error) {
    throw new Blocked(`could not read ${RECORD} at ${ref}: ${error.message}`);
  }
  if (upstream?.repo !== REPO) throw new Blocked(`${RECORD} names ${upstream?.repo}, not ${REPO}`);
  if (!/^[0-9a-f]{40}$/.test(upstream.commit)) {
    throw new Blocked(`${RECORD} has no full commit SHA: ${upstream.commit}`);
  }
  return upstream.commit;
}

/** Where `head` stands from `from`: ahead, behind, identical or diverged. */
async function compare(from, head) {
  const url = `${api}/repos/${REPO}/compare/${from}...${head}?per_page=1`;
  const token = process.env.GITHUB_TOKEN;
  const headers = { accept: 'application/vnd.github+json' };
  if (token) headers.authorization = `Bearer ${token}`;
  try {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()).status;
  } catch (error) {
    throw new Blocked(`could not compare ${from} with ${head} in ${REPO}: ${error.message}`);
  }
}

async function check() {
  const changed = git('diff', '--name-only', '--no-renames', base, 'HEAD', '--', FOLDER)
    .split('\n')
    .filter(Boolean);
  if (changed.length === 0) return `${FOLDER}/ did not change.`;
  if (!changed.includes(RECORD)) {
    throw new Blocked(`${changed.join(', ')} changed, but ${RECORD} did not`);
  }
  const commit = sourceCommit('HEAD');
  const isRefresh = git('ls-tree', '--name-only', base, '--', RECORD).trim() !== '';
  if (isRefresh) {
    const previous = sourceCommit(base);
    const status = await compare(previous, commit);
    if (status !== 'ahead') {
      throw new Blocked(`${commit} is not newer than ${previous} (GitHub says ${status})`);
    }
  }
  const onMain = await compare(commit, 'main');
  if (onMain !== 'ahead' && onMain !== 'identical') {
    throw new Blocked(`${commit} is not on informed-news main (GitHub says ${onMain})`);
  }
  return `${isRefresh ? 'Refresh' : 'First copy'} from ${REPO} ${commit}.`;
}

try {
  console.log(`Ledger change OK: ${await check()}`);
} catch (error) {
  if (!(error instanceof Blocked)) throw error;
  console.error(`BLOCKED until Phil decides: ${error.message}`);
  process.exitCode = 1;
}
