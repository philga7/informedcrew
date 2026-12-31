// Checks the PR title in PR_TITLE. It becomes the squash commit on main, which
// semantic-release reads, so it must be a Conventional Commit scoped to CREW keys.
import process from 'node:process';

const TYPES = [
  'feat',
  'fix',
  'perf',
  'refactor',
  'revert',
  'docs',
  'chore',
  'ci',
  'test',
  'style',
  'build',
];
const HEADER = /^([a-z]+)(?:\(([^()]*)\))?!?: (\S.*)$/;
const CREW_KEYS = /^CREW-[1-9]\d*(?:, ?CREW-[1-9]\d*)*$/;

function problems(title) {
  const match = HEADER.exec(title);
  if (!match) return ['It is not a Conventional Commit: "<type>(CREW-<n>): <subject>".'];

  const [, type, scope = '', subject] = match;
  const found = [];
  if (!TYPES.includes(type)) found.push(`Unknown type "${type}"; use one of ${TYPES.join(', ')}.`);
  if (!CREW_KEYS.test(scope)) {
    found.push('The scope must be one or more CREW keys, comma-separated: "CREW-1, CREW-2".');
  }
  if (/CREW-\d+/i.test(subject)) found.push('Ticket keys go in the scope, not the subject.');
  return found;
}

const title = (process.env.PR_TITLE ?? '').trim();
const found = problems(title);
if (found.length > 0) {
  console.error(`PR title rejected: ${JSON.stringify(title)}`);
  for (const problem of found) console.error(`- ${problem}`);
  console.error('Example: chore(CREW-1): scaffold repo');
  process.exit(1);
}
console.log(`PR title OK: ${title}`);
