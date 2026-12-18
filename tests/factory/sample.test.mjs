// Tests for tools/factory/sample.mjs (T0-143). Run: node --test tests/factory/sample.test.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CHECKLIST, formatSample, mergedPullRequests, pick } from '../../tools/factory/sample.mjs';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tools/factory/sample.mjs');
const DAY = 24 * 60 * 60 * 1000;

// A repository whose main has five squash merges in the last days, one older merge and one commit with no number.
const root = mkdtempSync(path.join(os.tmpdir(), 'factory-sample-'));
const git = (args, env = {}) => execFileSync('git', args, { cwd: root, encoding: 'utf8', env: { ...process.env, ...env } });
git(['init', '-q', '-b', 'main']);
git(['config', 'user.email', 'agent@example.invalid']);
git(['config', 'user.name', 'agent']);
git(['config', 'commit.gpgsign', 'false']);
const commit = (subject, file, daysAgo = 1) => {
  writeFileSync(path.join(root, file), subject);
  git(['add', file]);
  const date = new Date(Date.now() - daysAgo * DAY).toISOString();
  git(['commit', '-q', '-m', subject], { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date });
};
commit('docs: an old change (#1)', 'old.md', 30);
commit('chore: a commit pushed without a pull request', 'direct.md');
for (let n = 2; n <= 6; n++) commit(`feat(x): change ${n} (#${n})`, `f${n}.mjs`);
after(() => rmSync(root, { recursive: true, force: true }));

const sample = (...args) => spawnSync(process.execPath, [SCRIPT, '--root', root, ...args], { encoding: 'utf8' });

describe('factory:sample', () => {
  it('reads the pull requests merged into main within the window, with their files', () => {
    const merged = mergedPullRequests(root, 'main', 7);
    assert.deepEqual(merged.map((m) => m.number), [6, 5, 4, 3, 2], 'newest first, without the old merge or the direct commit');
    assert.deepEqual([merged[0].title, merged[0].files], ['feat(x): change 6', ['f6.mjs']]);
    assert.deepEqual(mergedPullRequests(root, 'main', 60).map((m) => m.number).at(-1), 1);
  });

  it('picks at most count, without repeats, the same ones for the same seed', () => {
    const merged = mergedPullRequests(root, 'main', 7);
    const a = pick(merged, { count: 3, seed: 'x' });
    assert.equal(a.length, 3);
    assert.equal(new Set(a.map((m) => m.number)).size, 3);
    assert.deepEqual(pick(merged, { count: 3, seed: 'x' }), a);
    assert.equal(pick(merged, { count: 10, seed: 'x' }).length, 5, 'never more than merged');
    const picks = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((seed) => pick(merged, { count: 1, seed })[0].number));
    assert.ok(picks.size > 1, 'different seeds pick different pull requests');
  });

  it('prints each pick with its number, title, files and the checklist', () => {
    const out = sample('--seed', 's');
    assert.equal(out.status, 0, out.stderr);
    assert.match(out.stdout, /^3 pull requests merged in the last 7 days, picked at random/);
    for (const q of CHECKLIST) assert.ok(out.stdout.includes(q), q);
    assert.equal((out.stdout.match(/^#\d+ feat\(x\): change \d$/gm) ?? []).length, 3);
    assert.match(out.stdout, /^ {2}f\d\.mjs$/m);
    assert.equal(sample('--seed', 's').stdout, out.stdout, 'a seed gives the same report');
    assert.equal((sample('--count', '1', '--seed', 's').stdout.match(/^#\d+ /gm) ?? []).length, 1);
  });

  it('says so when nothing merged in the window, and refuses a bad number', () => {
    const quiet = sample('--ref', 'main~6', '--days', '1');
    assert.equal(quiet.stdout.trim(), 'No pull request merged into main in the last 1 days, so there is nothing to sample.');
    assert.equal(formatSample([], { days: 7 }), 'No pull request merged into main in the last 7 days, so there is nothing to sample.');
    for (const bad of [['--count', '0'], ['--days', 'x'], ['--count']]) {
      const out = sample(...bad);
      assert.equal(out.status, 2, bad.join(' '));
      assert.match(out.stderr, /--count and --days take a whole number greater than 0/);
    }
  });
});
