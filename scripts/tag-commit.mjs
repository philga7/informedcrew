// Prints the commit a release tag points to. Refuses a name that is not a release tag, a tag
// that does not exist, and a commit that is not on main.
import { execFileSync } from 'node:child_process';
import process from 'node:process';

export const isReleaseTag = (tag) => typeof tag === 'string' && /^v\d+\.\d+\.\d+(?!\n)$/.test(tag);

export function tagCommit(tag, { cwd = process.cwd(), main = 'origin/main' } = {}) {
  if (!isReleaseTag(tag)) throw new Error(`Not a release tag (expected vX.Y.Z): ${tag}`);
  const git = (...args) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  let commit;
  try {
    commit = git('rev-parse', '--verify', `refs/tags/${tag}^{commit}`).trim();
  } catch {
    throw new Error(`There is no release ${tag}`);
  }
  try {
    git('merge-base', '--is-ancestor', commit, main);
  } catch {
    throw new Error(`${tag} is not on main`);
  }
  return commit;
}

if (import.meta.main) {
  try {
    console.log(tagCommit(process.argv[2]));
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  }
}
