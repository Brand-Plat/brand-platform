// Tests for tools/factory/metrics.mjs (T0-141). Run: node --test tests/factory/metrics.test.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { founderPlanGate } from '../../tools/factory/runtime/stages.mjs';
import { buildReport, formatReport, planChecks, revertRate, runMetrics } from '../../tools/factory/metrics.mjs';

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
  it('does not count what the founder sent back as a return (FD-018)', () => {
    const steps = [{ step: 1, stage: 'plan', outcome: 'revise', byFounder: true }, { step: 2, stage: 'plan', outcome: 'revise' }];

    assert.equal(runMetrics({ task: 'T0-001', runId: 'r', steps }).returns, 1);
  });

  it('counts each launch once, returns, founder and machine stops, graders and the last outcome', () => {
    assert.deepEqual(runMetrics(RECORD, SCORES), {
      task: 'T0-133',
      runId: 'run-1',
      costUsd: 3.75,
      agentSteps: 3,
      returns: 3,
      founderStops: 1,
      machineStops: 1,
      merged: false,
      tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      agentMs: 610,
      last: 'review stopped: return 4 exceeds loopLimit 3',
    });
  });

  // T0-153: what a run bought and how much of the model it used
  it('a run that reached end merged; tokens and agent time add each launch once, graders included', () => {
    const tok = (input, output, cacheRead, cacheWrite) => ({ input, output, cacheRead, cacheWrite });
    const record = {
      task: 'T0-151',
      runId: 'r',
      steps: [
        { step: 1, stage: 'plan', outcome: 'pass', usage: { ...use(1, 1000), tokens: tok(10, 20, 30, 40) } },
        { step: 1, stage: 'plan', outcome: 'pass', usage: { ...use(1, 1000), tokens: tok(10, 20, 30, 40) } },
        { step: 2, stage: 'implement', outcome: 'pass', usage: { ...use(2, 3000), tokens: tok(1, 2, 3, 4) } },
        { step: 3, stage: 'end', outcome: 'pass' },
      ],
    };
    const m = runMetrics(record, [{ scorer: 'task-outcome', usage: { ...use(0.5, 500), tokens: tok(100, 0, 0, 0) } }]);
    assert.equal(m.merged, true);
    assert.deepEqual(m.tokens, tok(111, 22, 33, 44));
    assert.equal(m.agentMs, 4500);
    assert.equal(m.costUsd, 3.5);
  });

  it('two launches with different usage both count', () => {
    const record = { task: 'T0-001', runId: 'r', steps: [{ step: 1, stage: 'plan', outcome: 'pass', usage: use(1, 1) }, { step: 2, stage: 'plan', outcome: 'pass', usage: use(1, 2) }] };
    assert.equal(runMetrics(record).agentSteps, 2);
    assert.equal(runMetrics(record).costUsd, 2);
  });

  it('a resumed session counts what its total rose by, not every total it reported', () => {
    // plan and implement share one Claude Code session, which reports its total so far at each launch (S-001)
    const session = (costUsd) => ({ ...use(costUsd, 10), sessionId: 'builder' });
    const record = {
      task: 'T0-001',
      runId: 'r',
      steps: [
        { step: 1, stage: 'plan', outcome: 'pass', usage: session(2) },
        { step: 2, stage: 'implement', outcome: 'revise', usage: session(5) },
        { step: 3, stage: 'audit-tests', outcome: 'pass', usage: { ...use(1, 10), sessionId: 'auditor' } },
        { step: 4, stage: 'implement', outcome: 'pass', usage: session(9) },
      ],
    };
    const m = runMetrics(record, [{ scorer: 'task-outcome', usage: { ...use(0.5, 10), sessionId: 'grader' } }]);
    assert.equal(m.costUsd, 10.5);
    assert.equal(m.agentSteps, 4);
    assert.equal(m.agentMs, 50);
  });

  const asked = (reason = '') => ({ step: 'final', stage: 'plan-review', outcome: 'waiting', reason: `waiting for the founder at founder_plan: ${reason}` });
  const note = (plan, more) => founderPlanGate({ plan, planHash: 'h', review: { planHash: 'h', verdict: 'PASS' }, answerFile: 'no-such-file', ...more }).note;
  const approved = (verdict) => ({ step: 2, stage: 'plan-review', outcome: 'pass', verdict });
  const sentBack = (verdict) => ({ step: 2, stage: 'plan-review', outcome: 'revise', verdict, byFounder: true });
  const none = { passedApproved: 0, passedSentBack: 0, gapsApproved: 0, gapsSentBack: 0, questions: 0, unchecked: 0 };
  for (const [what, steps, expected] of [
    ['a passed plan the founder approved', [asked(), approved('PASS')], { passedApproved: 1 }],
    ['a passed plan the founder sent back', [asked(), sentBack('PASS')], { passedSentBack: 1 }],
    ['a plan with gaps the founder approved', [asked(), approved('FAIL')], { gapsApproved: 1 }],
    ['a plan with gaps the founder sent back', [asked(), sentBack('FAIL')], { gapsSentBack: 1 }],
    ['a plan with an open question', [asked(note({ openQuestions: ['a', 'b'] })), sentBack('PASS')], { questions: 1 }],
    ['an open question after an edit by hand', [asked(note({ openQuestions: ['a'] }, { byHand: ['add an owner'] })), sentBack('PASS')], { questions: 1 }],
    ['an edit by hand that speaks of an open question', [asked(note({ openQuestions: [] }, { byHand: ['settle the open question in Q-001'] })), approved('PASS')], { passedApproved: 1 }],
    ['a plan nobody could review', [asked(), approved(undefined)], { unchecked: 1 }],
    ['a plan that did not wait', [approved('PASS')], {}],
    ['a plan that still waits', [asked()], {}],
    ['a run stopped while the plan waited', [asked('answer its 1 open question(s)'), { step: 'final', stage: 'plan-review', outcome: 'waiting', reason: 'paused: stopped' }, approved('PASS')], { questions: 1 }],
    ['a plan that did not wait after one the founder sent back', [asked(), sentBack('PASS'), { step: 3, stage: 'plan', outcome: 'pass' }, approved('PASS')], { passedSentBack: 1 }],
    ['a gap the planner closed before the founder saw the plan', [{ step: 1, stage: 'plan-review', outcome: 'fail', verdict: 'FAIL' }, { step: 2, stage: 'plan', outcome: 'pass' }, asked(), approved('PASS')], { passedApproved: 1 }],
  ]) {
    it(`FD-024: the score of the plan review counts ${what}`, () => assert.deepEqual(planChecks([{ steps }, {}]), { ...none, ...expected }));
  }

  it('a record with no steps reports zeros', () => {
    assert.deepEqual(runMetrics({ task: 'T0-001', runId: 'r' }), { task: 'T0-001', runId: 'r', costUsd: 0, agentSteps: 0, returns: 0, founderStops: 0, machineStops: 0, merged: false, tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, agentMs: 0, last: 'no steps' });
  });
});

describe('a spike is not a merged pull request (T0-162)', () => {
  it('T0-162: a spike run that reaches the end is not counted as merged', () => {
    const steps = [{ step: 1, stage: 'merge', outcome: 'pass', spike: true, pr: 7 }, { step: 2, stage: 'end', outcome: 'pass' }];
    assert.equal(runMetrics({ task: 'S-001', runId: 'r', steps }).merged, false);
    assert.equal(runMetrics({ task: 'T0-001', runId: 'r', steps: [{ ...steps[0], spike: undefined }, steps[1]] }).merged, true);
  });
});

describe('a launch waiting at a gate (FD-003)', () => {
  // The agent ran and was paid for, then a gate stopped the run before it recorded a numbered step: the launch is
  // in resume.pending only (.factory/runs/.archive/T0-027-d56da379, waiting at founder_plan with $1.27 spent).
  const waiting = {
    task: 'T0-027',
    runId: 'r',
    steps: [
      { step: 1, stage: 'plan', outcome: 'pass', usage: { ...use(2, 100), sessionId: 'a' } },
      { step: 'final', stage: 'plan', outcome: 'waiting', reason: 'waiting for the founder at founder_plan' },
    ],
    resume: { stage: 'plan', gate: 'founder_plan', pending: { usage: { ...use(1.27, 40), sessionId: 'b', tokens: { input: 7, output: 3, cacheRead: 0, cacheWrite: 0 } } } },
  };

  it('counts the waiting launch in cost, launches, agent time and tokens', () => {
    const m = runMetrics(waiting);
    assert.equal(m.costUsd, 3.27);
    assert.equal(m.agentSteps, 2);
    assert.equal(m.agentMs, 140);
    assert.deepEqual(m.tokens, { input: 7, output: 3, cacheRead: 0, cacheWrite: 0 });
  });

  it('counts it once when the resumed run records the same launch as a numbered step', () => {
    const resumed = { ...waiting, steps: [...waiting.steps, { step: 2, stage: 'plan', outcome: 'pass', usage: waiting.resume.pending.usage }] };
    assert.equal(runMetrics(resumed).costUsd, 3.27);
    assert.equal(runMetrics(resumed).agentSteps, 2);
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
      assert.deepEqual(report.totals, { runs: 2, costUsd: 4.75, agentSteps: 4, returns: 3, founderStops: 1, machineStops: 1, merged: 0, costPerMergedUsd: null, tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, medianAgentMs: 305.5 });
      assert.deepEqual(report.reverts, { ref: 'main', days: 30, commits: 3, reverts: 1, rate: 1 / 3 });
      assert.equal(report.problems.length, 1);
      assert.match(report.problems[0], /T0-125-broken[\\/]run\.json/);
      const text = formatReport(report);
      assert.match(text, /^total +2 +\$4\.75 +4 +3 +1 +1$/m);
      assert.match(text, /revert rate on main, last 30 days: 1 of 3 commits \(33\.3%\)/);
      assert.match(text, /^merged 0 of 2 runs; cost per merged pull request: none merged yet$/m);
      assert.match(text, /^median agent time per run: 0m 0s; tokens: 0 in, 0 out, 0 cache read, 0 cache write$/m);
      assert.match(text, /could not read .*T0-125-broken/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('cost per merged pull request is the total cost over the merged runs, and the median agent time is per run', () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'metrics-merged-'));
    try {
      const runs = path.join(root, '.factory', 'runs');
      const write = (dir, record) => (mkdirSync(path.join(runs, dir), { recursive: true }), writeFileSync(path.join(runs, dir, 'run.json'), JSON.stringify(record)));
      write('T0-001', { task: 'T0-001', runId: 'a', steps: [{ step: 1, stage: 'implement', outcome: 'pass', usage: { ...use(3, 60000), tokens: { input: 1000, output: 2000, cacheRead: 0, cacheWrite: 0 } } }, { step: 2, stage: 'end', outcome: 'pass' }] });
      write('.archive/T0-002-b', { task: 'T0-002', runId: 'b', steps: [{ step: 1, stage: 'plan', outcome: 'pass', usage: use(1, 120000) }] });
      write('.archive/T0-003-c', { task: 'T0-003', runId: 'c', steps: [{ step: 1, stage: 'plan', outcome: 'pass', usage: use(2, 600000) }] });
      const report = buildReport({ root, ref: 'main', days: 30 });
      assert.equal(report.totals.merged, 1);
      assert.equal(report.totals.costPerMergedUsd, 6, 'every run counts toward what merged changes cost');
      assert.equal(report.totals.medianAgentMs, 120000);
      const text = formatReport(report);
      assert.match(text, /^merged 1 of 3 runs; cost per merged pull request: \$6\.00$/m);
      assert.match(text, /^median agent time per run: 2m 0s; tokens: 1000 in, 2000 out, 0 cache read, 0 cache write$/m);
      assert.match(text, /^T0-001 +a +\$3\.00 +1 +0 +0 +0 +yes +1m 0s/m);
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
