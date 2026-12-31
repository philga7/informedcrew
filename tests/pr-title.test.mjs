import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/check-pr-title.mjs', import.meta.url));

// Runs the script as the workflow does: the title arrives in PR_TITLE.
function check(title) {
  return spawnSync(process.execPath, [script], {
    env: { ...process.env, PR_TITLE: title },
    encoding: 'utf8',
  });
}

const ACCEPTED = [
  'chore(CREW-1): scaffold repo',
  'fix(CREW-1, CREW-2): fix build',
  'feat(CREW-3)!: replace the deploy path',
  'docs(CREW-12): explain promotion',
];

const REJECTED = [
  'chore: scaffold',
  'fix(NEWS-1): fix',
  'fix(CREW-): fix',
  'update everything',
  'fix: something CREW-1',
  'fix(CREW-1): finish CREW-2',
  'fix(CREW-1, site): fix',
  'fix(crew-1): fix',
  'feature(CREW-1): add page',
  'Fix(CREW-1): fix',
  'fix(CREW-1) fix',
  'fix(CREW-1): ',
  'fix(CREW-1): "; exit 0; echo $(id) CREW-2',
  '',
];

describe('PR title check', () => {
  for (const title of ACCEPTED) {
    it(`accepts ${JSON.stringify(title)}`, () => {
      const { status, stdout, stderr } = check(title);
      assert.equal(status, 0, stderr);
      assert.match(stdout, /^PR title OK/);
    });
  }

  for (const title of REJECTED) {
    it(`rejects ${JSON.stringify(title)}`, () => {
      const { status, stderr } = check(title);
      assert.equal(status, 1);
      assert.match(stderr, /^PR title rejected/);
    });
  }
});
