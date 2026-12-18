// Tests for tools/factory/metrics.mjs (T0-141). Run: node --test tests/factory/metrics.test.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildReport, formatReport, revertRate, runMetrics } from '../../tools/factory/metrics.mjs';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tools/factory/metrics.mjs');
const use = (costUsd, durationMs) => ({ costUsd, turns: 3, durationMs });

// The shape of a real record (.factory/runs/.archive/T0-133-...): a resumed run writes the pending step into its
// founder wait and records the same launch again as a numbered step when it resumes.
const RECORD = {
  runId: 'run-1',
  task: 'T0-133',
  steps: [
    { step: 1, stage: 'plan', outcome: 'revise', reason: 'the plan does not pass', usage: use(2, 100) },
    { step: 'final', stage: 'plan', outcome: 'waiting', reason: 'waiting for the founder at founder_plan', resume: { pending: { usage: use(1, 200) } } },
    { step: 2, stage: 'plan', outcome: 'pass', usage: use(1, 200) },
    { step: 2, stage: 'plan', outcome: 'pass', usage: use(1, 200) },
    { step: 3, stage: 'verify', outcome: 'fail', reason: 'gates failed: G-062' },
    { step: 'final', stage: 'review', outcome: 'waiting', reason: 'machine problem: review gave no answer' },
    { step: 4, stage: 'review', outcome: 'fail', usage: use(0.5, 300) },
    { step: 'final', stage: 'review', outcome: 'stopped', reason: 'return 4 exceeds loopLimit 3' },
  ],
};
const SCORES = [{ scorer: 'plan-quality', usage: use(0.25, 10) }];

describe('one run', () => {
  it('counts each launch once, returns, founder and machine stops, graders and the last outcome', () => {
    assert.deepEqual(runMetrics(RECORD, SCORES), {
      task: 'T0-133',
      runId: 'run-1',
      costUsd: 3.75,
      agentSteps: 3,
      returns: 3,
      founderStops: 1,
      machineStops: 1,
      last: 'review stopped: return 4 exceeds loopLimit 3',
    });
  });

  it('two launches with different usage both count', () => {
    const record = { task: 'T0-001', runId: 'r', steps: [{ step: 1, stage: 'plan', outcome: 'pass', usage: use(1, 1) }, { step: 2, stage: 'plan', outcome: 'pass', usage: use(1, 2) }] };
    assert.equal(runMetrics(record).agentSteps, 2);
    assert.equal(runMetrics(record).costUsd, 2);
  });

  it('a record with no steps reports zeros', () => {
    assert.deepEqual(runMetrics({ task: 'T0-001', runId: 'r' }), { task: 'T0-001', runId: 'r', costUsd: 0, agentSteps: 0, returns: 0, founderStops: 0, machineStops: 0, last: 'no steps' });
  });
});

describe('revert rate', () => {
  it('counts a revert subject and a body that says it reverts, over all commits', () => {
    const commits = [{ subject: 'Revert "feat(x): y"', body: '' }, { subject: 'fix(x): undo z', body: 'This reverts commit abc.' }, { subject: 'feat(x): y', body: 'a revert is planned' }, { subject: 'docs(x): z', body: '' }];
    assert.deepEqual(revertRate(commits), { commits: 4, reverts: 2, rate: 0.5 });
    assert.deepEqual(revertRate([]), { commits: 0, reverts: 0, rate: 0 });
  });
});

function scratch() {
  const root = mkdtempSync(path.join(os.tmpdir(), 'metrics-'));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.test');
  git('config', 'user.name', 'Test');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.hooksPath', '/dev/null');
  for (const [subject, body] of [['feat(x): one', ''], ['fix(x): two', 'This reverts commit 1234567.'], ['docs(x): three', '']]) {
    writeFileSync(path.join(root, 'f.txt'), subject);
    git('add', 'f.txt');
    git('commit', '-q', '-m', subject, ...(body ? ['-m', body] : []));
  }
  const runs = path.join(root, '.factory', 'runs');
  mkdirSync(path.join(runs, 'T0-133'), { recursive: true });
  writeFileSync(path.join(runs, 'T0-133', 'run.json'), JSON.stringify(RECORD));
  writeFileSync(path.join(runs, 'T0-133', 'scores.json'), JSON.stringify(SCORES));
  mkdirSync(path.join(runs, '.archive', 'T0-070-old'), { recursive: true });
  writeFileSync(path.join(runs, '.archive', 'T0-070-old', 'run.json'), JSON.stringify({ task: 'T0-070', runId: 'old', steps: [{ step: 1, stage: 'plan', outcome: 'pass', usage: use(1, 1) }] }));
  mkdirSync(path.join(runs, '.archive', 'T0-125-broken'), { recursive: true });
  writeFileSync(path.join(runs, '.archive', 'T0-125-broken', 'run.json'), '{ not json');
  mkdirSync(path.join(runs, '.locks'), { recursive: true });
  return root;
}

describe('the report', () => {
  it('reads live and archived runs, adds them up, reports an unreadable record and the revert rate', () => {
    const root = scratch();
    try {
      const report = buildReport({ root, ref: 'main', days: 30 });
      assert.deepEqual(report.runs.map((r) => r.task), ['T0-070', 'T0-133']);
      assert.deepEqual(report.totals, { runs: 2, costUsd: 4.75, agentSteps: 4, returns: 3, founderStops: 1, machineStops: 1 });
      assert.deepEqual(report.reverts, { ref: 'main', days: 30, commits: 3, reverts: 1, rate: 1 / 3 });
      assert.equal(report.problems.length, 1);
      assert.match(report.problems[0], /T0-125-broken[\\/]run\.json/);
      const text = formatReport(report);
      assert.match(text, /^total +2 +\$4\.75 +4 +3 +1 +1$/m);
      assert.match(text, /revert rate on main, last 30 days: 1 of 3 commits \(33\.3%\)/);
      assert.match(text, /could not read .*T0-125-broken/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('the command prints the report as text or JSON and refuses a bad --days', () => {
    const root = scratch();
    try {
      const text = spawnSync(process.execPath, [SCRIPT, '--root', root], { encoding: 'utf8' });
      assert.equal(text.status, 0, text.stderr);
      assert.match(text.stdout, /^task +run +cost/);
      const json = spawnSync(process.execPath, [SCRIPT, '--root', root, '--json', '--days', '7'], { encoding: 'utf8' });
      assert.equal(json.status, 0, json.stderr);
      assert.equal(JSON.parse(json.stdout).reverts.days, 7);
      const bad = spawnSync(process.execPath, [SCRIPT, '--root', root, '--days', 'week'], { encoding: 'utf8' });
      assert.equal(bad.status, 2);
      assert.match(bad.stderr, /--days takes a whole number/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('a missing git history is a problem in the report, not a crash', () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'metrics-nogit-'));
    try {
      const report = buildReport({ root, ref: 'main', days: 30 });
      assert.equal(report.reverts, undefined);
      assert.match(report.problems.join(), /git log main/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
