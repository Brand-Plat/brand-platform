// T0-095: the factory's local runtime and its GitHub merge stage (factory/DECISIONS.md). Each acceptance case runs
// the real blueprint in factory/factory.yaml with stub harnesses and a stub GitHub; no network, no real agent.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse, stringify } from 'yaml';
import { readGates, readRules } from '../../tools/catalogue.mjs';
import { branchPolicyOk, enqueueRequest, enqueueResult, landProblem } from '../../tools/factory/land.mjs';
import { decide, DEEP_FILES, taskOf, verdictLines } from '../../tools/factory/merge-gate.mjs';
import { pickGates } from '../../tools/factory/gate.mjs';
import { askedOfFounder, benchBlueprint, benchFlag, benchRun, isTaskId, setupMarker, titleProblems, claudeVersionCheck, claudeVersionProblem, codeOwners, credentialProblems, environmentProblems, gitCredentialProblems, goOnAfterStop, loadFactory, MIN_CLAUDE_CODE, pendingSummary, openRecord, prBody, prepareWorktree, progressLine, pullRequestOf, pythonVersionProblem, run, resumesAfterDone, runStart, shell, shimTarget, taskFromBacklog, unansweredQuestion, unfinishedDependencies, worktreeBranch } from '../../tools/factory/run.mjs';
import { founderFiles, onlyStatusChanged, patternRegex } from '../../tools/factory/runtime/codeowners.mjs';
import { addUsage, makeAgentStage, noCommitQuestion } from '../../tools/factory/runtime/agent-stage.mjs';
import { compileBlueprint, failureSignature, INTERRUPTED, runTask, STOPPED } from '../../tools/factory/runtime/engine.mjs';
import { agentEnv, CHECK_STAGES, chooseHarness, DEEP_FILES as RUNTIME_DEEP_FILES, diffInput, FALLBACK_REVIEWER, founderQuestion, harnessArgs, tokensOf, isDeep, stageModel, appPorts, hasApp, hasSuite, judgeNotes, needsReview, READ_ONLY, READ_TOOLS, normalizePlan, readLabel, readPlan, readVerdict, reviewChecklist, reviewerOf, reviewReasons, runProcess, SCORE, STAGE_VERDICTS, providerOutage, stageLimits, stageTools, taskStage, usageOf, ownCosts } from '../../tools/factory/runtime/harness.mjs';
import { askToStop, processAlive, readLock, takeLock } from '../../tools/factory/runtime/lock.mjs';
import { MachineProblem, StopRequested } from '../../tools/factory/runtime/processes.mjs';
import { changedFiles, changeDiff, requirementIds, worktreeDigest, worktreeStatus } from '../../tools/factory/runtime/stages.mjs';
import { resolvePython } from '../../tools/factory/runtime/python.mjs';
import { checkedBefore, cannotStart, cleanUpAfterRun, conflictWithMain, editsByHand, founderMergeGate, founderPlanGate, localGates, handoff, merge, mergeResult, publish, reviewProviders, verdictComment, verify, verifyGates, waitForChecks, withPython, withReviewers } from '../../tools/factory/runtime/stages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHA = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const { factory, workers, scorers } = loadFactory(ROOT);
const blueprint = compileBlueprint(factory);
const PASSING = ['plan', 'implement', 'verify', 'audit-tests', 'e2e', 'review', 'publish', 'merge', 'handoff', 'end'];

function stubPorts(script = {}, gate = () => ({ opened: false })) {
  const records = [];
  const calls = [];
  const next = (stage) => (script[stage]?.length ? script[stage].shift() : { outcome: 'pass' });
  const deterministic = Object.fromEntries(['verify', 'publish', 'merge', 'handoff'].map((s) => [s, async () => (calls.push(s), next(s))]));
  return {
    records,
    calls,
    ports: {
      agent: async (stage) => (calls.push(stage), next(stage)),
      deterministic,
      gate: async (stage, g, ctx) => gate(stage, g, ctx),
      record: async (entry) => records.push(entry),
    },
  };
}

describe('the engine walks the blueprint by recorded outcomes', () => {
  it('a passing run reaches end with a record for every stage', async () => {
    const { ports, records } = stubPorts();
    const result = await runTask({ blueprint, task: { id: 'T0-000' }, ports });
    assert.equal(result.status, 'end');
    assert.deepEqual(records.map((r) => r.stage), PASSING);
  });

  it('a provider outage pauses the run where it was, resumable, instead of sending it back to implement', async () => {
    const { ports, calls, records } = stubPorts({ review: [{ outcome: 'waiting', reason: 'provider outage: codex: usage limit' }] });
    const result = await runTask({ blueprint, task: { id: 'T0-000' }, ports });
    assert.equal(result.status, 'waiting');
    assert.equal(result.stage, 'review');
    assert.equal(result.resume.stage, 'review');
    assert.ok(!calls.slice(calls.indexOf('review')).includes('implement'), calls.join(', '));
    assert.match(records.at(-1).reason, /^waiting for the provider: provider outage: codex/);
    assert.match(JSON.stringify(pendingSummary('T0-000', { steps: records, resume: result.resume }, [])), /when the provider is back: pnpm factory run T0-000/);
    const again = stubPorts();
    const resumed = await runTask({ blueprint, task: { id: 'T0-000' }, ports: again.ports, resume: result.resume });
    assert.equal(again.calls[0], 'review');
    assert.equal(resumed.status, 'end');
  });

  it('a machine problem or a question for the founder pauses the run without counting a return', async () => {
    for (const [stage, reason, says] of [['verify', 'machine problem: gate G-1 could not start', /^paused: machine problem: gate G-1/], ['implement', 'founder_answer: is this a false positive?', /^waiting for the founder at founder_answer: is this/]]) {
      const { ports, records } = stubPorts({ [stage]: [{ outcome: 'waiting', reason }] });
      const result = await runTask({ blueprint, task: { id: 'T0-000' }, ports });
      assert.deepEqual([result.status, result.stage, result.returns], ['waiting', stage, 0]);
      assert.match(records.at(-1).reason, says);
      const again = stubPorts();
      assert.equal((await runTask({ blueprint, task: { id: 'T0-000' }, ports: again.ports, resume: result.resume })).status, 'end');
      assert.equal(again.calls[0], stage);
    }
  });

  it('a killed run continues at the stage it had reached, not where it last waited', async () => {
    const { ports } = stubPorts({ verify: [{ outcome: 'fail', reason: 'gates failed: G-008', log: 'x' }] });
    const saved = [];
    ports.checkpoint = async (resume) => saved.push(resume);
    await runTask({ blueprint, task: { id: 'T0-000' }, ports, resume: { stage: 'implement', gate: 'founder_answer: q?', step: 1, returns: 0 } });
    assert.deepEqual(saved.slice(0, 3).map((r) => [r.stage, r.gate, r.step, r.returns]), [['verify', INTERRUPTED, 2, 0], ['implement', INTERRUPTED, 3, 1], ['verify', INTERRUPTED, 4, 1]]);
    assert.equal(saved[1].lastFailure.reason, 'gates failed: G-008', 'the implementer still learns what to fix');
    assert.equal(saved.at(-1).stage, 'handoff');
  });

  it('a stop pauses the run at its stage: between stages, while one runs, and when it ends an agent', async () => {
    for (const during of ['between', 'throws', 'agent']) {
      let stopped = false;
      const { ports } = stubPorts();
      ports.stopRequested = () => stopped;
      const agent = ports.agent;
      ports.agent = async (stage) => {
        if (stage !== 'review') return agent(stage);
        stopped = true;
        if (during === 'throws') throw new StopRequested();
        return during === 'agent' ? { outcome: 'waiting', reason: 'machine problem: review gave no answer: claude-code exited 1' } : { outcome: 'pass' };
      };
      const result = await runTask({ blueprint, task: { id: 'T0-000' }, ports });
      assert.deepEqual([result.status, result.resume.stage, result.resume.gate, result.returns], ['waiting', during === 'between' ? 'publish' : 'review', STOPPED, 0], during);
    }
  });

  it('a machine problem thrown inside a stage or a founder gate pauses the run there, and the resumed run finishes', async () => {
    for (const where of ['review', 'founder_plan', 'founder_merge']) {
      let broken = true;
      const { ports, calls } = stubPorts();
      const { agent, gate } = ports;
      const fail = () => {
        if (broken) throw new MachineProblem('git could not list the changed files');
      };
      ports.agent = async (stage, ...rest) => {
        if (where === 'review' && stage === 'review') fail();
        return agent(stage, ...rest);
      };
      ports.gate = async (stage, g, ...rest) => {
        if (g.name === where) fail();
        return gate(stage, g, ...rest);
      };
      const paused = await runTask({ blueprint, task: { id: 'T0-000' }, ports });
      assert.deepEqual([paused.status, paused.reason, paused.returns], ['waiting', 'machine problem: git could not list the changed files', 0], where);
      broken = false;
      assert.equal((await runTask({ blueprint, task: { id: 'T0-000' }, ports, resume: paused.resume })).status, 'end', where);
      assert.equal(calls.filter((c) => c === 'plan').length, 1, 'the finished plan is kept');
    }
  });

  it('an error that is not a machine problem still ends the run', async () => {
    const { ports } = stubPorts();
    ports.agent = async () => {
      throw new TypeError('a bug');
    };
    await assert.rejects(runTask({ blueprint, task: { id: 'T0-000' }, ports }), TypeError);
  });

  it('a failing gate in verify returns the run to implement', async () => {
    const { ports, calls } = stubPorts({ verify: [{ outcome: 'fail', reason: 'G-008 failed' }] });
    const result = await runTask({ blueprint, task: { id: 'T0-000' }, ports });
    assert.equal(result.status, 'end');
    assert.equal(result.returns, 1);
    assert.deepEqual(calls.slice(0, 5), ['plan', 'implement', 'verify', 'implement', 'verify']);
  });

  it('every judgement and deterministic failure returns to implement', async () => {
    for (const stage of ['verify', 'publish', 'audit-tests', 'review', 'e2e', 'merge']) {
      const { ports, calls } = stubPorts({ [stage]: [{ outcome: 'fail' }] });
      await runTask({ blueprint, task: { id: 'T0-000' }, ports });
      assert.equal(calls[calls.indexOf(stage) + 1], 'implement', `${stage} fail goes to implement`);
    }
  });

  it(`stops at the return after loopLimit (${blueprint.loopLimit})`, async () => {
    const fails = Array.from({ length: 10 }, () => ({ outcome: 'fail' }));
    const { ports, calls } = stubPorts({ review: fails });
    const result = await runTask({ blueprint, task: { id: 'T0-000' }, ports });
    assert.equal(result.status, 'stopped');
    assert.equal(result.returns, blueprint.loopLimit + 1);
    assert.equal(calls.filter((c) => c === 'review').length, blueprint.loopLimit + 1);
    assert.ok(!calls.includes('merge'));
  });

  it('a plan revision counts against loopLimit like a return to implement', async () => {
    const revisions = Array.from({ length: blueprint.loopLimit }, () => ({ outcome: 'revise', reason: 'criteria is empty' }));
    const { ports } = stubPorts({ plan: revisions, verify: [{ outcome: 'fail' }] });
    const result = await runTask({ blueprint, task: { id: 'T0-000' }, ports });
    assert.equal(result.status, 'stopped');
    assert.equal(result.returns, blueprint.loopLimit + 1);
  });

  it('a deterministic stage that fails the same way twice in a row stops the run early', async () => {
    const same = { outcome: 'fail', reason: `gates failed: G-008 on ${SHA}` };
    const { ports, calls } = stubPorts({ verify: [same, { ...same, reason: `gates failed: G-008 on ${OTHER}` }] });
    const result = await runTask({ blueprint, task: { id: 'T0-000' }, ports });
    assert.equal(result.status, 'stopped');
    assert.match(result.reason, /verify failed the same way twice/);
    assert.equal(calls.filter((c) => c === 'verify').length, 2);
  });

  it('a different deterministic failure, a judge failing twice, or main moving twice is not a stuck run', async () => {
    const changing = stubPorts({ verify: [{ outcome: 'fail', reason: 'gates failed: G-008' }, { outcome: 'fail', reason: 'gates failed: G-010' }] });
    assert.equal((await runTask({ blueprint, task: { id: 'T0-000' }, ports: changing.ports })).status, 'end');
    const judged = stubPorts({ review: [{ outcome: 'fail' }, { outcome: 'fail' }] });
    assert.equal((await runTask({ blueprint, task: { id: 'T0-000' }, ports: judged.ports })).status, 'end');
    const behind = { outcome: 'fail', kind: 'behind', reason: 'the branch was behind main' };
    const moving = stubPorts({ merge: [behind, { ...behind }] });
    assert.equal((await runTask({ blueprint, task: { id: 'T0-000' }, ports: moving.ports })).status, 'end');
    // main moving twice into the same file (docs/architecture/MODULES.md, which several pull requests can change) is new work (FD-010 item 5)
    const conflict = { outcome: 'fail', kind: 'conflict', files: ['docs/architecture/MODULES.md'], reason: 'the branch conflicts with main in docs/architecture/MODULES.md' };
    const twice = stubPorts({ publish: [conflict, { ...conflict }] });
    assert.equal((await runTask({ blueprint, task: { id: 'T0-000' }, ports: twice.ports })).status, 'end');
    assert.equal(failureSignature('verify', { reason: `x ${SHA}` }), failureSignature('verify', { reason: `x ${OTHER}` }));
  });

  it('the same gate failing on a different test is progress, not a repeat', async () => {
    const first = { outcome: 'fail', reason: 'gates failed: G-008', log: 'not ok 1 - a refund cannot exceed the payment' };
    const second = { outcome: 'fail', reason: 'gates failed: G-008', log: 'not ok 4 - a refund is recorded once' };
    const { ports, calls } = stubPorts({ verify: [first, second] });
    assert.equal((await runTask({ blueprint, task: { id: 'T0-000' }, ports })).status, 'end');
    assert.equal(calls.filter((c) => c === 'verify').length, 3);
    const inModule = (m) => failureSignature('verify', { reason: 'gates failed: G-008', log: `FAIL modules/${m}/src/index.test.ts > rejects a negative amount` });
    assert.notEqual(inModule('orders'), inModule('catalog'));
  });

  it('the same failing test, run twice by the real test runner, is one failure', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'signature-'));
    try {
      const file = path.join(dir, 'a.test.mjs');
      writeFileSync(file, "import { test } from 'node:test';\nimport assert from 'node:assert';\ntest('a refund cannot exceed its payment', () => assert.equal(1 + 1, 3));\n");
      const env = { ...process.env };
      delete env.NODE_TEST_CONTEXT;
      const runOnce = () => spawnSync(process.execPath, ['--test', '--test-reporter=tap', file], { encoding: 'utf8', env }).stdout;
      const [first, second] = [runOnce(), runOnce()];
      assert.match(first, /duration_ms/);
      assert.equal(failureSignature('verify', { reason: 'gates failed: G-008', log: first }), failureSignature('verify', { reason: 'gates failed: G-008', log: second }));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    const vitest = (clock, took) => failureSignature('verify', { reason: 'gates failed: G-008', log: `FAIL modules/orders/a.test.ts\n Start at  ${clock}\n Duration  ${took}s` });
    assert.equal(vitest('14:02:33', '1.20'), vitest('14:09:01', '2.05'));
  });

  it('a run resumed after a founder wait still stops on a repeated failure', async () => {
    const failure = { outcome: 'fail', reason: 'gates failed: G-008', log: 'not ok 1' };
    const signature = failureSignature('verify', failure);
    const resume = { stage: 'verify', step: 5, returns: 1, lastFailure: { stage: 'verify', ...failure, signature } };
    const { ports } = stubPorts({ verify: [{ ...failure }] });
    const result = await runTask({ blueprint, task: { id: 'T0-000' }, ports, resume });
    assert.equal(result.status, 'stopped');
    assert.match(result.reason, /failed the same way twice/);
  });

  it('a waiting run records its last failure for the resume', async () => {
    const { ports, records } = stubPorts({ verify: [{ outcome: 'fail', reason: 'gates failed: G-008', log: 'x' }] }, (stage, g) => (g.name === 'founder_merge' ? { opened: true, answer: 'waiting' } : { opened: false }));
    const result = await runTask({ blueprint, task: { id: 'T0-000' }, ports });
    assert.equal(result.status, 'waiting');
    assert.equal(records.at(-1).resume.lastFailure.reason, 'gates failed: G-008');
  });

  it('a stage with no edge for its outcome, or an error, stops the run and keeps the reason', async () => {
    const noEdge = stubPorts({ plan: [{ outcome: 'fail', reason: 'the planner could not plan' }] });
    assert.match((await runTask({ blueprint, task: { id: 'T0-000' }, ports: noEdge.ports })).reason, /no edge for outcome 'fail': the planner could not plan/);
    const error = stubPorts({ review: [{ outcome: 'error', reason: 'review: the stage changed files in the worktree' }] });
    const result = await runTask({ blueprint, task: { id: 'T0-000' }, ports: error.ports });
    assert.equal(result.status, 'stopped');
    assert.match(result.reason, /changed files in the worktree/);
  });

  it('an outcome the blueprint does not know stops the run', async () => {
    const { ports } = stubPorts({ verify: [{ outcome: 'maybe' }] });
    const result = await runTask({ blueprint, task: { id: 'T0-000' }, ports });
    assert.equal(result.status, 'stopped');
    assert.match(result.reason, /'maybe'/);
  });

  it('founder_plan waits with the plan kept, and resuming does not plan again', async () => {
    let answer = 'waiting';
    const gate = (stage, g) => (g.name === 'founder_plan' ? { opened: true, answer } : { opened: false });
    const first = stubPorts({}, gate);
    const waiting = await runTask({ blueprint, task: { id: 'T0-000' }, ports: first.ports });
    assert.equal(waiting.status, 'waiting');
    assert.equal(waiting.resume.stage, 'plan');
    assert.equal(waiting.resume.gate, 'founder_plan');
    assert.deepEqual(first.calls, ['plan']);
    answer = 'approved';
    const second = stubPorts({}, gate);
    const done = await runTask({ blueprint, task: { id: 'T0-000' }, ports: second.ports, resume: waiting.resume });
    assert.equal(done.status, 'end');
    assert.equal(second.calls[0], 'implement', 'the plan is not run again');
  });

  it('a wait at founder_plan says what the founder has to commit first (FD-001)', async () => {
    const { ports, records } = stubPorts({}, (stage, g) => (g.name === 'founder_plan' ? { opened: true, answer: 'waiting', note: 'commit this' } : { opened: false }));
    const waiting = await runTask({ blueprint, task: { id: 'T0-000' }, ports });
    assert.deepEqual([waiting.note, waiting.resume.gate], ['commit this', 'founder_plan']);
    assert.equal(records.at(-1).reason, 'waiting for the founder at founder_plan: commit this');
  });

  it("founder_plan 'revise' sends the plan back and counts as a return", async () => {
    let n = 0;
    const gate = (stage, g) => (g.name === 'founder_plan' && n++ === 0 ? { opened: true, answer: 'revise', note: 'split AC-2' } : { opened: false });
    const { ports, calls, records } = stubPorts({}, gate);
    const result = await runTask({ blueprint, task: { id: 'T0-000' }, ports });
    assert.equal(result.returns, 1);
    assert.deepEqual(calls.slice(0, 2), ['plan', 'plan']);
    assert.match(records[0].reason, /split AC-2/);
  });

  it("founder_merge 'approved' runs the merge stage knowing the founder approved", async () => {
    const gate = (stage, g) => (g.name === 'founder_merge' ? { opened: true, answer: 'approved' } : { opened: false });
    const { ports } = stubPorts({}, gate);
    let seen;
    ports.deterministic.merge = async (ctx) => ((seen = ctx.founderApproved), { outcome: 'pass' });
    assert.equal((await runTask({ blueprint, task: { id: 'T0-000' }, ports })).status, 'end');
    assert.equal(seen, true);
  });

  it('founder_merge decides before the merge stage runs, so a waiting merge never starts', async () => {
    const gate = (stage, g) => (g.name === 'founder_merge' ? { opened: true, answer: 'waiting' } : { opened: false });
    const { ports, calls } = stubPorts({}, gate);
    const result = await runTask({ blueprint, task: { id: 'T0-000' }, ports });
    assert.equal(result.status, 'waiting');
    assert.equal(result.stage, 'merge');
    assert.equal(result.resume.gate, 'founder_merge', 'the wait names its gate, so a done task resumes only from here');
    assert.ok(!calls.includes('merge'));
  });

  it("a merge stage that waits for another reason records that reason, not founder_merge", async () => {
    const { ports } = stubPorts({ merge: [{ outcome: 'waiting', reason: 'factory-merge could not be dispatched: offline' }] });
    const result = await runTask({ blueprint, task: { id: 'T0-000' }, ports });
    assert.equal(result.status, 'waiting');
    assert.equal(result.resume.stage, 'merge');
    assert.equal(result.resume.gate, 'factory-merge could not be dispatched: offline');
  });
});

describe('which changed files need the founder', () => {
  const codeowners = '/tools/ @f\n/docs/product/tasks/ @f\n/docs/process/ @f\n*.sql @f\n';
  // a task file of docs/product/tasks/ (factory/decisions/FD-013.md)
  const task = (status, title = 'x') => `id: T0-001\ntitle: ${title}\nstatus: ${status}\ndescription: |\n  text\n`;
  const own = 'docs/product/tasks/T0-001.yaml';

  it('a CODEOWNERS path opens founder_merge', () => {
    assert.deepEqual(founderFiles({ changed: ['tools/x.mjs', 'apps/web/a.ts'], codeowners, taskId: 'T0-001' }), ['tools/x.mjs']);
  });

  it("a change to the task's own status alone does not", () => {
    assert.deepEqual(founderFiles({ changed: [own], codeowners, taskId: 'T0-001', tasksBase: task('planned'), tasksHead: task('done') }), []);
  });

  it('any other backlog change does', () => {
    assert.deepEqual(founderFiles({ changed: [own], codeowners, taskId: 'T0-001', tasksBase: task('planned'), tasksHead: task('done', 'renamed') }), [own]);
    const other = 'docs/product/tasks/T0-002.yaml';
    assert.deepEqual(founderFiles({ changed: [other], codeowners, taskId: 'T0-001', tasksBase: task('planned'), tasksHead: task('done') }), [other], "another task's file");
    assert.equal(onlyStatusChanged(task('planned'), task('done').replace('title: x', 'title: x\nowner: y')), false, 'an added line');
    assert.equal(onlyStatusChanged(task('planned'), task('planned').replace('  text', '  status: done')), false, 'a deeper line that only looks like a status');
  });

  it('the line comparison agrees with a real task file', () => {
    const real = readFileSync(path.join(ROOT, 'docs/product/tasks/T0-095.yaml'), 'utf8');
    const now = /^status: (\S+)$/m.exec(real)[1];
    const changed = real.replace(/^status: \S+$/m, `status: ${now === 'done' ? 'planned' : 'done'}`);
    assert.notEqual(changed, real);
    assert.equal(onlyStatusChanged(real, changed), true);
    assert.equal(onlyStatusChanged(real, changed.replace(/^title: /m, 'title: x')), false);
  });

  it('matches patterns the way GitHub does', () => {
    assert.ok(patternRegex('*.sql').test('packages/db/m/001.sql'));
    assert.ok(patternRegex('/tools/').test('tools/a/b.mjs'));
    assert.ok(!patternRegex('/tools/').test('apps/tools/a.mjs'));
    assert.ok(patternRegex('**/AGENTS.md').test('AGENTS.md'));
    assert.ok(patternRegex('docs/*.md').test('docs/a.md') && !patternRegex('docs/*.md').test('docs/x/a.md'));
  });
});

describe('the merge gate in GitHub lands only the reviewed commit', () => {
  const comment = (author, sha = SHA) => ({ user: { login: author }, body: `Factory verdicts\n\naudit-tests: VERDICT: PASS ${sha}\nreview: VERDICT: APPROVE ${sha}\ne2e: VERDICT: NO-APP ${sha}` });
  const good = () => ({
    sha: SHA,
    taskId: 'T0-001',
    pr: { state: 'open', draft: false, base: { ref: 'main' }, head: { sha: SHA }, user: { login: 'agent' }, changed_files: 1, mergeable_state: 'blocked' },
    files: { count: 1, names: ['apps/web/a.ts'] },
    codeowners: '/tools/ @f\n',
    checkRuns: [{ name: 'gates', status: 'completed', conclusion: 'success' }, { name: 'post', status: 'completed', conclusion: 'skipped' }],
    comments: [comment('agent')],
  });

  it('lands a reviewed, green commit that needs no founder', () => assert.deepEqual(decide(good()), { ok: true, reasons: [] }));

  it('refuses a head that differs from the reviewed SHA', () => {
    const input = { ...good(), pr: { ...good().pr, head: { sha: OTHER } } };
    assert.match(decide(input).reasons.join(), /not the reviewed/);
  });

  it('refuses a failing, pending or missing check', () => {
    for (const run of [{ name: 'lint', status: 'completed', conclusion: 'failure' }, { name: 'lint', status: 'in_progress', conclusion: null }]) {
      assert.equal(decide({ ...good(), checkRuns: [...good().checkRuns, run] }).ok, false);
    }
    assert.match(decide({ ...good(), checkRuns: [] }).reasons.join(), /'gates' has not succeeded/);
  });

  it('refuses verdicts for another commit, or posted by anyone but the pull request author', () => {
    assert.equal(decide({ ...good(), comments: [comment('agent', OTHER)] }).ok, false);
    assert.equal(decide({ ...good(), comments: [comment('someone')] }).ok, false);
    const noReview = { user: { login: 'agent' }, body: `audit-tests: VERDICT: PASS ${SHA}\ne2e: VERDICT: PASS ${SHA}` };
    assert.match(decide({ ...good(), comments: [noReview] }).reasons.join(), /no review verdict/);
  });

  it('refuses a commit the reviewer did not approve', () => {
    const asked = { user: { login: 'agent' }, body: `audit-tests: VERDICT: PASS ${SHA}\nreview: VERDICT: CHANGES REQUESTED ${SHA}\ne2e: VERDICT: PASS ${SHA}` };
    assert.match(decide({ ...good(), comments: [asked] }).reasons.join(), /no review verdict/);
  });

  it('lands a change with no review only when it is not deep (founder decision, 2026-12-18)', () => {
    const shallow = { user: { login: 'agent' }, body: `audit-tests: VERDICT: PASS ${SHA}\nreview: VERDICT: SHALLOW ${SHA}\ne2e: VERDICT: NO-APP ${SHA}` };
    const files = (names) => ({ files: { count: names.length, names }, pr: { ...good().pr, changed_files: names.length } });
    const code = ['apps/web/a.ts', 'apps/web/b.ts', 'apps/web/c.ts', 'apps/web/d.ts', 'apps/web/e.ts'];
    assert.deepEqual(decide({ ...good(), comments: [shallow] }), { ok: true, reasons: [] });
    assert.deepEqual(decide({ ...good(), ...files(code.slice(0, DEEP_FILES - 1)), comments: [shallow] }), { ok: true, reasons: [] });
    const deep = decide({ ...good(), ...files(code), comments: [shallow] });
    assert.equal(deep.kind, 'commit');
    assert.match(deep.reasons.join(), /SHALLOW, but 5 changed files are outside docs\/, so the change is deep and needs a review/);
    assert.deepEqual(decide({ ...good(), ...files(code), comments: [comment('agent')] }), { ok: true, reasons: [] });
    assert.deepEqual(decide({ ...good(), ...files(code.map((f) => `docs/${f}`)), comments: [shallow] }), { ok: true, reasons: [] });
    assert.equal(DEEP_FILES, RUNTIME_DEEP_FILES);
  });

  it('refuses a change that needs the founder, and says the founder decides', () => {
    const result = decide({ ...good(), files: { count: 1, names: ['tools/x.mjs'] } });
    assert.match(result.reasons.join(), /founder approves/);
    assert.equal(result.kind, 'founder');
  });

  it('fails closed when CODEOWNERS on main cannot be read or owns nothing', () => {
    for (const codeowners of [undefined, '', '# no owners\n']) {
      const result = decide({ ...good(), codeowners, files: { count: 1, names: ['.github/workflows/ci.yml'] } });
      assert.deepEqual([result.ok, result.kind], [false, 'setup']);
    }
  });

  it('refuses when GitHub listed fewer files than the pull request changes', () => {
    assert.equal(decide({ ...good(), pr: { ...good().pr, changed_files: 2 } }).kind, 'setup');
    assert.equal(decide({ ...good(), files: { count: 3000, names: ['a'] }, pr: { ...good().pr, changed_files: 3000 } }).ok, false);
  });

  it('judges each check by its newest run, so a cancelled run\'s failed gates does not block a later success', () => {
    const runs = [
      { id: 1, name: 'gates', status: 'completed', conclusion: 'failure' },
      { id: 2, name: 'gates', status: 'completed', conclusion: 'success' },
    ];
    assert.equal(decide({ ...good(), checkRuns: runs }).ok, true);
    assert.equal(decide({ ...good(), checkRuns: [...runs, { id: 3, name: 'gates', status: 'completed', conclusion: 'failure' }] }).ok, false, 'a newer failure still refuses');
  });

  it("requires 'gates' to have succeeded, not been skipped", () => {
    for (const conclusion of ['skipped', 'neutral']) {
      assert.equal(decide({ ...good(), checkRuns: [{ name: 'gates', status: 'completed', conclusion }] }).ok, false);
    }
  });

  it('a branch behind main may land: the merge queue runs the gates on it on top of the newest main (T0-154)', () => {
    assert.deepEqual(decide({ ...good(), behindBy: 2 }), { ok: true, reasons: [] });
    assert.equal(decide({ ...good(), pr: { ...good().pr, head: { sha: OTHER } } }).kind, 'commit');
  });

  it('refuses a closed, draft or non-main pull request, a short SHA and a body with no task', () => {
    assert.equal(decide({ ...good(), pr: { ...good().pr, state: 'closed' } }).ok, false);
    assert.equal(decide({ ...good(), pr: { ...good().pr, draft: true } }).ok, false);
    assert.equal(decide({ ...good(), pr: { ...good().pr, base: { ref: 'dev' } } }).ok, false);
    assert.equal(decide({ ...good(), sha: 'abc' }).ok, false);
    assert.equal(decide({ ...good(), taskId: undefined }).ok, false);
    assert.equal(taskOf('x\n\nTask: T0-095\n'), 'T0-095');
  });

  it('lands only while the environment admits main alone and the head is still the reviewed SHA', () => {
    const env = { deployment_branch_policy: { protected_branches: false, custom_branch_policies: true } };
    const main = [{ name: 'main', type: 'branch' }];
    assert.ok(branchPolicyOk(env, main));
    assert.ok(!branchPolicyOk(null, main), 'no environment');
    assert.ok(!branchPolicyOk({ deployment_branch_policy: null }, []), 'every branch admitted');
    assert.ok(!branchPolicyOk({ deployment_branch_policy: { protected_branches: true, custom_branch_policies: false } }, []), 'protected branches');
    assert.ok(!branchPolicyOk(env, [...main, { name: 'feat/*', type: 'branch' }]), 'another branch');
    assert.ok(!branchPolicyOk(env, [{ name: 'main', type: 'tag' }]), 'a tag');
    const pr = { state: 'open', head: { sha: SHA } };
    assert.equal(landProblem({ sha: SHA, pr, environment: env, policies: main }), null);
    assert.match(landProblem({ sha: SHA, pr: { ...pr, head: { sha: OTHER } }, environment: env, policies: main }), /not the reviewed/);
    assert.match(landProblem({ sha: SHA, pr, environment: null, policies: [] }), /main alone/);
    assert.match(landProblem({ sha: SHA, pr: { ...pr, state: 'closed' }, environment: env, policies: main }), /^the pull request is closed/);
  });

  // T0-154: the ruleset requires the merge queue, so the reviewed SHA is queued, never merged directly
  it('land adds the reviewed SHA to the merge queue, pinned to that SHA, and says who acts when it cannot', () => {
    const req = enqueueRequest('PR_kwDO1', SHA);
    assert.match(req.query, /enqueuePullRequest\(input: \{ pullRequestId: \$id, expectedHeadOid: \$sha \}\)/);
    assert.deepEqual(req.variables, { id: 'PR_kwDO1', sha: SHA });
    assert.deepEqual(enqueueResult({ data: { enqueuePullRequest: { mergeQueueEntry: { position: 2, state: 'QUEUED' } } } }, SHA), { result: 'queued', detail: `${SHA} at position 2` });
    assert.equal(enqueueResult({ errors: [{ message: 'The expected head oid does not match the head of the pull request' }] }, SHA).result, 'commit', 'a moved head goes back through the checks');
    const blocked = enqueueResult({ errors: [{ message: 'Pull request is not in a mergeable state' }] }, SHA);
    assert.deepEqual(blocked, { result: 'blocked', detail: 'Pull request is not in a mergeable state' });
    assert.equal(enqueueResult({ data: { enqueuePullRequest: { mergeQueueEntry: null } } }, SHA).result, 'blocked', 'no entry: not queued');
    const land = readFileSync(path.join(ROOT, 'tools/factory/land.mjs'), 'utf8');
    assert.doesNotMatch(land, /\/pulls\/\$\{pr\}\/merge/, 'no direct merge, which the merge queue refuses');
  });

  it('the ruleset requires the merge queue and no up-to-date branch (T0-154)', () => {
    const rules = JSON.parse(readFileSync(path.join(ROOT, '.github/rulesets/main.json'), 'utf8')).rules;
    const queue = rules.find((r) => r.type === 'merge_queue');
    assert.ok(queue, 'a merge_queue rule');
    assert.equal(queue.parameters.merge_method, 'SQUASH');
    assert.equal(queue.parameters.grouping_strategy, 'ALLGREEN', 'every entry passes the gates, so each squash commit was tested');
    for (const key of ['check_response_timeout_minutes', 'max_entries_to_build', 'max_entries_to_merge', 'min_entries_to_merge', 'min_entries_to_merge_wait_minutes']) assert.ok(Number.isInteger(queue.parameters[key]), key);
    assert.equal(rules.find((r) => r.type === 'required_status_checks').parameters.strict_required_status_checks_policy, false);
    assert.deepEqual(rules.find((r) => r.type === 'pull_request').parameters.allowed_merge_methods, ['squash']);
  });

  it('the workflow keeps the token in one job that runs only from main and runs no package code', () => {
    const wf = parse(readFileSync(path.join(ROOT, '.github/workflows/factory-merge.yml'), 'utf8'));
    assert.deepEqual(Object.keys(wf.on), ['workflow_dispatch']);
    assert.deepEqual(wf.permissions, {});
    assert.deepEqual(Object.keys(wf.jobs), ['merge']);
    const job = wf.jobs.merge;
    assert.equal(job.environment, 'factory-merge');
    assert.match(job.if, /^github\.ref == 'refs\/heads\/main'$/);
    assert.ok(Object.values(job.permissions).every((p) => p === 'read'), 'the workflow token only reads');
    assert.doesNotMatch(JSON.stringify(job.steps), /install|setup-node|action-setup|cache/, 'no package code runs next to the token');
    const checkout = job.steps[0];
    assert.equal(checkout.with.ref, 'main');
    assert.equal(checkout.with['persist-credentials'], false);
    const scripts = checkout.with['sparse-checkout'].trim().split('\n');
    assert.deepEqual(scripts, ['tools/factory/merge-gate.mjs', 'tools/factory/land.mjs', 'tools/factory/runtime/codeowners.mjs']);
    const withSecret = job.steps.filter((step) => JSON.stringify(step).includes('secrets.'));
    assert.deepEqual(withSecret.map((step) => step.run), ['node tools/factory/land.mjs'], 'only the landing step gets the token');
    assert.equal(job.steps.at(-1), withSecret[0], 'it runs last, after the decision step');
    for (const step of job.steps) assert.doesNotMatch(step.run ?? '', /\$\{\{/, 'inputs reach scripts only through env');
    for (const file of scripts) {
      const text = readFileSync(path.join(ROOT, file), 'utf8');
      for (const [, spec] of text.matchAll(/^import [^;]* from '([^']+)';$/gm)) {
        const local = spec.startsWith('.') && scripts.includes(path.posix.join(path.posix.dirname(file), spec));
        assert.ok(spec.startsWith('node:') || local, `${file} imports ${spec}`);
      }
    }
  });

  it('the verdict comment the runtime posts satisfies every line the gate requires', () => {
    const verdicts = { 'audit-tests': 'PASS', review: 'APPROVE', e2e: 'NO-APP' };
    const body = verdictComment(SHA, verdicts, 'r');
    for (const [stage, line] of Object.entries(verdictLines(SHA))) assert.ok(line.test(body), `${stage} line`);
    assert.equal(decide({ ...good(), comments: [{ user: { login: 'agent' }, body }] }).ok, true);
  });

  it('a NO-SUITE verdict comment from the runtime satisfies the gate (T0-118)', () => {
    const body = verdictComment(SHA, { 'audit-tests': 'PASS', review: 'APPROVE', e2e: 'NO-SUITE' }, 'r');
    assert.equal(decide({ ...good(), comments: [{ user: { login: 'agent' }, body }] }).ok, true);
  });

  it('a SHALLOW verdict comment from the runtime satisfies the gate for a change that is not deep', () => {
    const body = verdictComment(SHA, { 'audit-tests': 'PASS', review: 'SHALLOW', e2e: 'NO-APP' }, 'r');
    assert.equal(decide({ ...good(), comments: [{ user: { login: 'agent' }, body }] }).ok, true);
    assert.doesNotMatch(body, /cross-review/);
  });

  it('accepts only a whole verdict line', () => {
    assert.ok(!verdictLines(SHA).review.test(`review: VERDICT: APPROVE ${SHA}x`));
  });
});

describe('the local merge stage', () => {
  const sys = (head, prView, log = '') => ({
    calls: [],
    statuses: ['planned'],
    async run(cmd, args) {
      this.calls.push([cmd, ...args].join(' '));
      if (cmd === 'git' && args[0] === 'show') return { code: 0, stdout: `id: T0-001\nstatus: ${this.statuses.length > 1 ? this.statuses.shift() : this.statuses[0]}\n`, stderr: '' };
      if (cmd === 'git' && args[0] === 'rev-parse') return { code: 0, stdout: `${head}\n`, stderr: '' };
      if (cmd === 'gh' && args[0] === 'pr' && args[1] === 'view') return { code: 0, stdout: JSON.stringify(prView), stderr: '' };
      if (cmd === 'gh' && args[0] === 'run' && args[1] === 'view') return { code: 0, stdout: log, stderr: '' };
      if (cmd === 'gh' && args[0] === 'api' && args.includes('.head.sha')) return { code: 0, stdout: `${OTHER}\n`, stderr: '' };
      if (cmd === 'git' && args[0] === 'merge') head = args[2];
      if (cmd === 'gh' && args[0] === 'run' && args[1] === 'list') return { code: 0, stdout: JSON.stringify([{ databaseId: 1, createdAt: '9999', status: 'completed', conclusion: 'success', url: 'u' }]), stderr: '' };
      // the merge queue (T0-154): each answer in turn, the last one repeated
      if (cmd === 'gh' && args[0] === 'api' && args[1] === 'graphql') {
        const answer = this.queue.length > 1 ? this.queue.shift() : (this.queue[0] ?? { state: 'OPEN', mergeQueueEntry: null });
        return { code: 0, stdout: JSON.stringify({ data: { repository: { pullRequest: answer } } }), stderr: '' };
      }
      return { code: 0, stdout: '', stderr: '' };
    },
    queue: [],
    sleep: async () => {},
  });

  it('refuses a head that differs from the reviewed SHA without dispatching anything', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-merge-'));
    const s = sys(OTHER, {});
    const result = await merge(s, { cwd: dir, recordDir: dir, repo: 'o/r', ghEnv: {}, pr: 3, sha: SHA, verdicts: {}, runId: 'r', taskId: 'T0-001' });
    rmSync(dir, { recursive: true, force: true });
    assert.equal(result.outcome, 'fail');
    assert.ok(!s.calls.some((c) => c.includes('workflow run')));
    const lost = await merge(sys('', {}), { cwd: dir, recordDir: os.tmpdir(), repo: 'o/r', ghEnv: {}, pr: 3, sha: SHA, verdicts: {}, runId: 'r', taskId: 'T0-001' });
    assert.deepEqual([lost.outcome, /^machine problem: the worktree/.test(lost.reason)], ['waiting', true], 'no worktree is not a moved head');
    const noHandoff = await handoff(sys('', {}), { cwd: dir, recordDir: dir, python: 'p', mergeCommit: OTHER, taskId: 'T0-001' });
    assert.equal(noHandoff.outcome, 'waiting', 'a handoff with no worktree cannot name the next task');
  });

  it('dispatches factory-merge for the reviewed SHA and passes only once GitHub shows the merge', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-merge-'));
    const merged = sys(SHA, { state: 'OPEN' });
    const run = merged.run.bind(merged);
    merged.run = async (cmd, args) => {
      const landed = merged.calls.some((c) => c.includes('workflow run'));
      return landed && args[0] === 'pr' && args[1] === 'view' ? { code: 0, stdout: JSON.stringify({ state: 'MERGED', mergeCommit: { oid: OTHER } }), stderr: '' } : run(cmd, args);
    };
    const pass = await merge(merged, { cwd: dir, recordDir: dir, repo: 'o/r', ghEnv: {}, pr: 3, sha: SHA, verdicts: { 'audit-tests': 'PASS', review: 'APPROVE', e2e: 'NO-APP' }, runId: 'r', taskId: 'T0-001' });
    assert.equal(pass.outcome, 'pass');
    assert.ok(merged.calls.some((c) => c.includes(`workflow run factory-merge.yml --repo o/r --ref main -f pr=3 -f sha=${SHA}`)));
    rmSync(dir, { recursive: true, force: true });
  });

  const touchesNothing = (s) => assert.ok(!s.calls.some((c) => /workflow run|pr comment|update-branch|git merge |fetch origin feat/.test(c)), s.calls.join('\n'));

  it('a pull request that is already merged passes at once, whatever the task row says, and nothing is posted or started', async (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-merge-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const input = { cwd: dir, recordDir: dir, repo: 'o/r', ghEnv: {}, pr: 3, sha: SHA, branch: 'feat/t0-001-x', verdicts: {}, runId: 'r', taskId: 'T0-001' };
    for (const [head, taskStatus, founderApproved, by] of [
      [SHA, 'done', false, 'already merged'],
      [SHA, 'planned', false, 'already merged'],
      [SHA, 'retired', false, 'already merged'],
      [SHA, 'done', true, 'founder'],
    ]) {
      const s = sys(head, { state: 'MERGED', mergeCommit: { oid: OTHER } });
      s.statuses = [taskStatus];
      const result = await merge(s, { ...input, founderApproved });
      assert.deepEqual([result.outcome, result.mergeCommit, result.by], ['pass', OTHER, by], `${head} ${taskStatus}`);
      touchesNothing(s);
    }
  });

  it('a merged pull request never ends the run while the worktree holds commits it does not, which clean-up would delete', async (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-merge-'));
    t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
    const git = (...args) => {
      const out = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=', ...args], { cwd: dir, encoding: 'utf8' });
      assert.equal(out.status, 0, out.stderr);
      return out.stdout.trim();
    };
    git('init', '-q', '-b', 'feat/t0-001-x');
    const [reviewed, second, third] = ['reviewed', 'second', 'third'].map((m) => (git('commit', '-q', '--allow-empty', '-m', m), git('rev-parse', 'HEAD')));
    const mergeAt = async (worktree, mergedHead, extra) => {
      git('reset', '-q', '--hard', worktree);
      const sys = { run: async (cmd, args, options) => (cmd === 'git' ? run(cmd, args, { cwd: options.cwd }) : { code: 0, stdout: JSON.stringify({ state: 'MERGED', mergeCommit: { oid: OTHER }, headRefOid: mergedHead }), stderr: '' }) };
      return merge(sys, { cwd: dir, recordDir: dir, repo: 'o/r', ghEnv: {}, pr: 3, sha: reviewed, branch: 'feat/t0-001-x', verdicts: {}, runId: 'r', taskId: 'T0-001', ...extra });
    };
    for (const extra of [{}, { founderApproved: true }]) {
      const kept = await mergeAt(second, reviewed, extra);
      assert.equal(kept.outcome, 'waiting', JSON.stringify(extra));
      assert.match(kept.reason, new RegExp(`^pull request #3 is merged, but the worktree's head ${second} holds commits it may not`));
    }
    assert.equal((await mergeAt(second, SHA)).outcome, 'waiting', 'a merged head this machine does not have says nothing about the commits');
    assert.deepEqual([(await mergeAt(reviewed, reviewed)).outcome, (await mergeAt(reviewed, reviewed)).mergedHead], ['pass', undefined], 'the way out: the worktree back at the reviewed commit');
    const newer = await mergeAt(second, third);
    assert.deepEqual([newer.outcome, newer.mergedHead], ['pass', third], 'every commit is in what was merged');
  });

  it('the handoff says when the merged commit is not the one the factory checked', async (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-merge-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const text = async (more) => (await handoff(sys(SHA, {}), { cwd: dir, recordDir: dir, python: 'p', mergeCommit: OTHER, taskId: 'T0-001', ...more }), readFileSync(path.join(dir, 'handoff.md'), 'utf8'));
    assert.match(await text({ sha: SHA, mergedHead: OTHER }), new RegExp(`Merged as ${OTHER}\\. The pull request was merged at ${OTHER}, not at ${SHA}, the commit the factory checked`));
    assert.doesNotMatch(await text({ sha: SHA }), /the commit the factory checked/);
    const runtime = readFileSync(new URL('../../tools/factory/run.mjs', import.meta.url), 'utf8');
    assert.match(runtime, /return handoff\(sys, \{[^\n]*sha: merged\?\.sha, mergedHead: merged\?\.mergedHead/);
    assert.match(runtime, /if \(providers\.fallback && !isFinished\(await taskStatusOnMain\(sys, \{ cwd, ghEnv, taskId: task\.id \}\)\)\)/, 'a finished task gets no edit of its pull request');
  });

  it('an approved merge that GitHub does not show yet waits for the founder, and nothing is dispatched', async (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-merge-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const s = sys(SHA, { state: 'OPEN' });
    const result = await merge(s, { cwd: dir, recordDir: dir, repo: 'o/r', ghEnv: {}, pr: 3, sha: SHA, branch: 'feat/t0-001-x', verdicts: {}, runId: 'r', taskId: 'T0-001', founderApproved: true });
    assert.deepEqual([result.outcome, result.reason], ['waiting', 'founder_merge']);
    touchesNothing(s);
  });

  it('a done or retired task whose pull request is not merged waits: it is never dispatched and never goes back to implement', async (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-merge-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const input = { cwd: dir, recordDir: dir, repo: 'o/r', ghEnv: {}, pr: 3, sha: SHA, branch: 'feat/t0-001-x', verdicts: {}, runId: 'r', taskId: 'T0-001' };
    for (const taskStatus of ['done', 'retired'])
      for (const [head, state, queue] of [
        [SHA, 'OPEN', []],
        [SHA, 'CLOSED', []],
        [OTHER, 'OPEN', []],
        [SHA, 'OPEN', [{ state: 'OPEN', mergeQueueEntry: { state: 'AWAITING_CHECKS', position: 1 } }, { state: 'OPEN', mergeQueueEntry: null }]],
      ]) {
        const s = sys(head, { state });
        s.queue = queue;
        s.statuses = [taskStatus];
        const result = await merge(s, input);
        assert.equal(result.outcome, 'waiting');
        assert.match(result.reason, new RegExp(`^T0-001 is ${taskStatus} on main, but its pull request #3 is not merged \\(${state.toLowerCase()}\\)`));
        touchesNothing(s);
      }
  });

  it('the task row is read from main when the stage runs, so a task retired during the run is not merged', async (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-merge-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const input = { cwd: dir, recordDir: dir, repo: 'o/r', ghEnv: {}, pr: 3, sha: SHA, branch: 'feat/t0-001-x', verdicts: {}, runId: 'r', taskId: 'T0-001' };
    const s = sys(SHA, { state: 'OPEN' });
    s.statuses = ['retired'];
    assert.equal((await merge(s, input)).outcome, 'waiting');
    const [fetched, shown] = [s.calls.findIndex((c) => c.endsWith('fetch origin main')), s.calls.indexOf('git show origin/main:docs/product/tasks/T0-001.yaml')];
    assert.ok(fetched >= 0 && fetched < shown, 'main is fetched first, so the row is the newest');
    const goes = sys(SHA, { state: 'OPEN' });
    await merge(goes, input);
    assert.ok(goes.calls.some((c) => c.includes('workflow run')));
    assert.equal(goes.calls.filter((c) => c.endsWith('fetch origin main')).length, 1, 'the row and the conflict are judged on the same main');
    const closed = sys(SHA, { state: 'OPEN' }, 'FACTORY-MERGE-RESULT: behind the branch is behind main\n');
    closed.statuses = ['planned', 'retired'];
    const open = closed.run.bind(closed);
    closed.run = async (cmd, args) => (args[1] === 'view' && args[0] === 'pr' && closed.statuses.length === 1 ? { code: 0, stdout: '{"state":"CLOSED"}', stderr: '' } : open(cmd, args));
    assert.match((await merge(closed, input)).reason, /not merged \(closed\).*take it out of the merge queue/);

    // retired while factory-merge or the merge queue worked: nothing goes back to implement and the branch is left alone (FD-001 item 5)
    const queued = { state: 'OPEN', mergeQueueEntry: { state: 'AWAITING_CHECKS', position: 1 } };
    for (const [log, queue] of [
      ['FACTORY-MERGE-RESULT: commit check lint concluded failure\n', []],
      ['FACTORY-MERGE-RESULT: behind the branch is behind main\n', []],
      ['', [queued, { state: 'OPEN', mergeQueueEntry: null }]],
    ]) {
      const late = sys(SHA, { state: 'OPEN' }, log);
      late.statuses = ['planned', 'retired'];
      late.queue = queue;
      const result = await merge(late, input);
      assert.deepEqual([result.outcome, /^T0-001 is retired on main/.test(result.reason)], ['waiting', true], log || 'dropped from the queue');
      assert.ok(!late.calls.some((c) => /update-branch|git merge /.test(c)), late.calls.join('\n'));
      assert.equal(JSON.parse(readFileSync(path.join(dir, 'merge.json'), 'utf8')).outcome, 'waiting');
    }
  });

  it('a task row that cannot be read from main pauses the run before anything is dispatched', async (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-merge-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const input = { cwd: dir, recordDir: dir, repo: 'o/r', ghEnv: {}, pr: 3, sha: SHA, branch: 'feat/t0-001-x', verdicts: {}, runId: 'r', taskId: 'T0-001' };
    for (const [verb, answer] of [
      ['fetch', { code: 128, stdout: '', stderr: 'fatal: Could not resolve host' }],
      ['show', { code: 128, stdout: '', stderr: 'fatal: path does not exist' }],
      ['show', { code: 0, stdout: '', stderr: '' }],
      ['show', { code: 0, stdout: 'id: [', stderr: '' }],
    ]) {
      const s = sys(SHA, { state: 'OPEN' });
      const run = s.run.bind(s);
      s.run = async (cmd, args) => (cmd === 'git' && args.includes(verb) ? answer : run(cmd, args));
      await assert.rejects(merge(s, input), MachineProblem, `${verb} ${answer.stdout}`);
      touchesNothing(s);
    }
  });

  it('a pull request GitHub cannot show pauses the merge before anything is dispatched', async (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-merge-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const s = sys(SHA, {});
    const run = s.run.bind(s);
    s.run = async (cmd, args) => (args[0] === 'pr' && args[1] === 'view' ? { code: 1, stdout: '', stderr: 'error connecting to api.github.com' } : run(cmd, args));
    const result = await merge(s, { cwd: dir, recordDir: dir, repo: 'o/r', ghEnv: {}, pr: 3, sha: SHA, branch: 'feat/t0-001-x', verdicts: {}, runId: 'r', taskId: 'T0-001' });
    assert.deepEqual([result.outcome, /^machine problem: pull request #3 could not be read from GitHub/.test(result.reason)], ['waiting', true]);
    touchesNothing(s);
  });

  it('a refusal goes back to implement only when the commit is the problem', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-merge-'));
    const input = { cwd: dir, recordDir: dir, repo: 'o/r', ghEnv: {}, pr: 3, sha: SHA, branch: 'feat/t0-001-x', verdicts: {}, runId: 'r', taskId: 'T0-001' };
    const open = { state: 'OPEN' };
    const commit = await merge(sys(SHA, open, 'x\nFACTORY-MERGE-RESULT: commit check lint concluded failure\n'), input);
    assert.deepEqual([commit.outcome, commit.kind], ['fail', undefined]);
    for (const kind of ['setup', 'founder', 'blocked']) {
      assert.equal((await merge(sys(SHA, open, `FACTORY-MERGE-RESULT: ${kind} why\n`), input)).outcome, 'waiting', kind);
    }
    assert.equal((await merge(sys(SHA, open, ''), input)).outcome, 'waiting', 'no result line: the workflow did not run its checks');
    const behind = sys(SHA, open, 'FACTORY-MERGE-RESULT: behind the branch is behind main\n');
    const updated = await merge(behind, input);
    rmSync(dir, { recursive: true, force: true });
    assert.deepEqual([updated.outcome, updated.kind], ['fail', 'behind']);
    assert.ok(behind.calls.some((c) => c.includes(`pulls/3/update-branch -f expected_head_sha=${SHA}`)));
    assert.ok(behind.calls.some((c) => c.endsWith('fetch origin feat/t0-001-x')));
    assert.ok(behind.calls.some((c) => c === `git merge --ff-only ${OTHER}`), 'the worktree moves to exactly the new head');
    assert.match(updated.reason, new RegExp(OTHER));
    assert.deepEqual(mergeResult('FACTORY-MERGE-RESULT: ok a\nFACTORY-MERGE-RESULT: setup b c'), { kind: 'setup', detail: 'b c' });
  });

  it('a pull request that conflicts with main by the time it is merged goes back to implement, and nothing is dispatched (FD-010 item 5)', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-merge-'));
    const s = sys(SHA, { state: 'OPEN' }, '');
    const run = s.run.bind(s);
    s.run = async (cmd, args) => (cmd === 'git' && args[0] === 'merge-tree' ? { code: 1, stdout: 'abc\nfactory/factory.yaml\n', stderr: '' } : run(cmd, args));
    const result = await merge(s, { cwd: dir, recordDir: dir, repo: 'o/r', ghEnv: {}, pr: 3, sha: SHA, branch: 'feat/t0-001-x', verdicts: {}, runId: 'r', taskId: 'T0-001' });
    rmSync(dir, { recursive: true, force: true });
    assert.deepEqual([result.outcome, result.kind, result.files], ['fail', 'conflict', ['factory/factory.yaml']]);
    assert.ok(!s.calls.some((c) => c.includes('workflow run') || c.startsWith('gh pr comment')), 'no verdicts posted and no merge dispatched');
  });

  it('a dropped pull request that GitHub cannot update because it conflicts goes back to implement with the merge started (FD-010 item 5)', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-merge-'));
    const s = sys(SHA, { state: 'OPEN' }, 'FACTORY-MERGE-RESULT: behind the branch is behind main\n');
    const run = s.run.bind(s);
    // the head merged into main when the stage began; factory-merge then found the branch behind, and main's newer commits conflict with it (FD-010)
    let updating = false;
    s.run = async (cmd, args) => {
      if (cmd === 'gh' && args.some((a) => a.endsWith('/update-branch'))) {
        updating = true;
        return { code: 1, stdout: '', stderr: 'gh: merge conflict between base and head (HTTP 422)' };
      }
      if (cmd === 'git' && args[0] === 'merge-tree') return updating ? { code: 1, stdout: 'abc\nfactory/DECISIONS.md\n', stderr: '' } : { code: 0, stdout: 'abc\n', stderr: '' };
      return run(cmd, args);
    };
    const result = await merge(s, { cwd: dir, recordDir: dir, repo: 'o/r', ghEnv: {}, pr: 3, sha: SHA, branch: 'feat/t0-001-x', verdicts: {}, runId: 'r', taskId: 'T0-001' });
    const recorded = JSON.parse(readFileSync(path.join(dir, 'merge.json'), 'utf8'));
    rmSync(dir, { recursive: true, force: true });
    assert.deepEqual([result.outcome, result.kind, result.files], ['fail', 'conflict', ['factory/DECISIONS.md']], 'not left waiting for the founder');
    assert.equal(recorded.kind, 'conflict');
    assert.ok(updating, 'GitHub was asked to update the branch first');
    assert.ok(s.calls.includes('git merge --no-edit origin/main'));
  });

  it('a queued merge waits for the queue: merged passes, dropped updates from main, still queued waits, already queued is not dispatched again (T0-154)', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-merge-'));
    const input = { cwd: dir, recordDir: dir, repo: 'o/r', ghEnv: {}, pr: 3, sha: SHA, branch: 'feat/t0-001-x', verdicts: {}, runId: 'r', queueTimeoutMs: 0 };
    const open = { state: 'OPEN' };
    const queued = 'FACTORY-MERGE-RESULT: queued sha at position 1\n';
    const notQueued = { state: 'OPEN', mergeQueueEntry: null };
    const inQueue = { state: 'OPEN', mergeQueueEntry: { state: 'AWAITING_CHECKS', position: 1 } };

    const lands = sys(SHA, open, queued);
    lands.queue = [notQueued, inQueue, { state: 'MERGED', mergeCommit: { oid: OTHER }, mergeQueueEntry: null }];
    const pass = await merge(lands, { ...input, queueTimeoutMs: 60000 });
    assert.deepEqual([pass.outcome, pass.mergeCommit, pass.by], ['pass', OTHER, 'merge-queue']);
    assert.ok(lands.calls.some((c) => c.includes('workflow run factory-merge.yml')));
    const query = lands.calls.find((c) => c.startsWith('gh api graphql'));
    assert.match(query, /mergeQueueEntry/);
    assert.match(query, /-f owner=o -f name=r -F number=3/);

    const dropped = sys(SHA, open, queued);
    dropped.queue = [notQueued, inQueue, notQueued];
    const back = await merge(dropped, { ...input, queueTimeoutMs: 60000 });
    assert.deepEqual([back.outcome, back.kind], ['fail', 'behind'], 'the queue found it breaks on top of main: update the branch and check again');
    assert.match(back.reason, /dropped from the merge queue/);
    assert.ok(dropped.calls.some((c) => c.includes(`pulls/3/update-branch -f expected_head_sha=${SHA}`)));

    const slow = sys(SHA, open, queued);
    slow.queue = [notQueued, inQueue];
    const waits = await merge(slow, input);
    assert.equal(waits.outcome, 'waiting');
    assert.match(waits.reason, /still in the merge queue/);

    const resumed = sys(SHA, open, '');
    resumed.queue = [inQueue, { state: 'MERGED', mergeCommit: { oid: OTHER }, mergeQueueEntry: null }];
    const again = await merge(resumed, { ...input, queueTimeoutMs: 60000 });
    assert.equal(again.outcome, 'pass');
    assert.ok(!resumed.calls.some((c) => c.includes('workflow run')), 'a pull request already in the queue is not dispatched again');
    assert.ok(!resumed.calls.some((c) => c.startsWith('gh pr comment')), 'nor are its verdicts posted twice');
    rmSync(dir, { recursive: true, force: true });
  });

  it("publish waits until CI is idle on the commit and reads each check's newest run", async () => {
    const lint = '{"id":1,"name":"lint","status":"completed","conclusion":"success"}\n';
    const stale = '{"id":2,"name":"gates","status":"completed","conclusion":"failure"}\n';
    const states = [
      [lint, 0],
      [lint + stale, 1],
      [`${lint}${stale}{"id":4,"name":"lint","status":"completed","conclusion":"success"}\n`, 1],
      [`${lint}${stale}{"id":4,"name":"lint","status":"completed","conclusion":"success"}\n{"id":5,"name":"gates","status":"completed","conclusion":"success"}\n`, 0],
    ];
    let polls = 0;
    const s = {
      async run(cmd, args) {
        if (args[0] === 'run') return { code: 0, stdout: `${states[Math.min(polls - 1, 3)][1]}\n`, stderr: '' };
        polls += 1;
        return { code: 0, stdout: states[Math.min(polls - 1, 3)][0], stderr: '' };
      },
      sleep: async () => {},
    };
    const runs = await waitForChecks(s, { repo: 'o/r', sha: SHA, pollMs: 0 });
    assert.equal(polls, 4, 'the stale failed gates alone, with a run still active, is not the answer');
    assert.deepEqual(runs.map((r) => [r.name, r.id, r.conclusion]), [['lint', 4, 'success'], ['gates', 5, 'success']]);
  });

  it('publish edits an open pull request before it pushes, so no cancelled run lands on the new commit', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-publish-'));
    const calls = [];
    const s = {
      async run(cmd, args) {
        calls.push(`${cmd} ${args.join(' ')}`);
        if (cmd === 'git' && args[0] === 'rev-parse') return { code: 0, stdout: `${SHA}\n`, stderr: '' };
        if (cmd === 'gh' && args[0] === 'pr' && args[1] === 'list') return { code: 0, stdout: '7\n', stderr: '' };
        if (cmd === 'gh' && args[0] === 'api') return { code: 0, stdout: '{"id":1,"name":"gates","status":"completed","conclusion":"success"}\n', stderr: '' };
        return { code: 0, stdout: '', stderr: '' };
      },
      sleep: async () => {},
    };
    const result = await publish(s, { cwd: dir, recordDir: dir, branch: 'feat/t0-001-x', title: 't', body: 'b', ghEnv: {}, repo: 'o/r' });
    rmSync(dir, { recursive: true, force: true });
    assert.deepEqual([result.outcome, result.pr], ['pass', 7]);
    const edit = calls.findIndex((c) => c.startsWith('gh pr edit 7'));
    const push = calls.findIndex((c) => c.includes(' push '));
    assert.ok(edit >= 0 && push > edit, calls.join('\n'));
  });

  it('a git read that decides a review or an approval pauses the run when git fails, and never counts as no change', async () => {
    const answer = (failing) => ({ run: async (_cmd, args) => (args[0] === failing ? { code: 128, stdout: '', stderr: 'fatal: bad object\n' } : { code: 0, stdout: 'tools/x.mjs\n', stderr: '' }) });
    const input = { cwd: '.', repo: 'o/r', ghEnv: {}, taskId: 'T0-001', pr: 3, founders: ['f'] };
    const paused = { name: 'MachineProblem', message: /fatal: bad object/ };
    await assert.rejects(changedFiles(answer('diff'), '.'), paused);
    await assert.rejects(changeDiff(answer('diff'), '.'), paused);
    await assert.rejects(founderMergeGate(answer('diff'), input), paused);
    await assert.rejects(founderMergeGate(answer('show'), input), paused, "main's CODEOWNERS");
    assert.deepEqual(await changedFiles(answer(), '.'), ['tools/x.mjs']);
    assert.deepEqual(await changedFiles({ run: async () => ({ code: 0, stdout: '', stderr: '' }) }, '.'), [], 'a branch that changes nothing');
    const run = readFileSync(new URL('../../tools/factory/run.mjs', import.meta.url), 'utf8');
    assert.match(run, /^ {4}diff: \(\) => changeDiff\(sys, cwd\),$/m);
    assert.match(run, /^ {4}changedFiles: \(\) => changedFiles\(sys, cwd\),$/m);
    assert.match(run, /^ {4}status: \(\) => worktreeStatus\(sys, cwd\),$/m);
    assert.match(run, /^ {4}digest: \(\) => worktreeDigest\(sys, cwd\),$/m);
  });

  it('a worktree that git cannot read never counts as a clean one', async (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-status-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const paused = { name: 'MachineProblem', message: /fatal: index file corrupt/ };
    const broken = { run: async () => ({ code: 128, stdout: '', stderr: 'fatal: index file corrupt\n' }) };
    await assert.rejects(worktreeStatus(broken, dir), paused);
    await assert.rejects(worktreeDigest(broken, dir), paused);
    const listing = (stdout) => ({ run: async () => ({ code: 0, stdout, stderr: '' }) });
    assert.equal(await worktreeStatus(listing(' M a.md\n'), dir), ' M a.md\n');
    writeFileSync(path.join(dir, 'a.md'), 'one');
    const one = await worktreeDigest(listing('a.md\0gone.md\0'), dir);
    assert.equal(await worktreeDigest(listing('gone.md\0a.md\0'), dir), one, 'the order git lists files in does not matter');
    writeFileSync(path.join(dir, 'a.md'), 'two');
    assert.notEqual(await worktreeDigest(listing('a.md\0gone.md\0'), dir), one);

    assert.equal(spawnSync('git', ['init', '-q', dir]).status, 0);
    mkdirSync(path.join(dir, 'new'));
    writeFileSync(path.join(dir, 'new/b.md'), 'one');
    assert.match(await worktreeStatus({ run }, dir), /^\?\? new\/b\.md$/m, 'every untracked file is named, not only its folder');
    const untracked = await worktreeDigest({ run }, dir);
    writeFileSync(path.join(dir, 'new/b.md'), 'two');
    assert.notEqual(await worktreeDigest({ run }, dir), untracked, "an untracked file's content counts");
  });

  it('founder_merge waits, then follows a founder merge or a change request on the head', async () => {
    const make = (view, status = 'planned') => ({
      async run(cmd, args) {
        if (cmd === 'git' && args[0] === 'diff') return { code: 0, stdout: 'tools/x.mjs\n', stderr: '' };
        if (cmd === 'git' && args[1] === 'origin/main:docs/product/tasks/T0-001.yaml') return { code: 0, stdout: `status: ${status}\n`, stderr: '' };
        if (cmd === 'git' && args[0] === 'show') return { code: 0, stdout: '/tools/ @f\n', stderr: '' };
        return { code: 0, stdout: JSON.stringify(view), stderr: '' };
      },
    });
    const input = { cwd: '.', repo: 'o/r', ghEnv: {}, taskId: 'T0-001', pr: 3, founders: ['f'] };
    assert.equal((await founderMergeGate(make({ headRefOid: SHA, reviews: [] }), input)).answer, 'waiting');
    assert.equal((await founderMergeGate(make({ mergeCommit: { oid: OTHER } }), input)).answer, 'approved');
    const asked = { headRefOid: SHA, reviews: [{ author: { login: 'f' }, state: 'CHANGES_REQUESTED', commit: { oid: SHA }, body: 'rename it' }] };
    assert.deepEqual((await founderMergeGate(make(asked), input)).note, 'rename it');
    const stale = { headRefOid: SHA, reviews: [{ author: { login: 'f' }, state: 'CHANGES_REQUESTED', commit: { oid: OTHER } }] };
    assert.equal((await founderMergeGate(make(stale), input)).answer, 'waiting', 'a change request on an older commit does not count');
    // FD-010 item 5: the founder cannot merge a pull request that conflicts with main, so the run goes back to resolve it
    const calls = [];
    const conflicting = (status) => {
      const plain = make({ headRefOid: SHA, reviews: [] }, status).run;
      return {
        run: async (cmd, args) => {
          calls.push([cmd, ...args].join(' '));
          if (cmd === 'git' && args[0] === 'merge-tree') return { code: 1, stdout: 'abc\ndocs/architecture/MODULES.md\n', stderr: '' };
          return plain(cmd, args);
        },
      };
    };
    // a done or retired task has no work to go back to: the gate stays closed, and merge says why the run waits (FD-001)
    for (const taskStatus of ['done', 'retired']) {
      for (const view of [{ headRefOid: SHA, reviews: [] }, asked]) assert.deepEqual(await founderMergeGate(make(view, taskStatus), input), { opened: false }, taskStatus);
      assert.equal((await founderMergeGate(make({ mergeCommit: { oid: OTHER } }, taskStatus), input)).answer, 'approved', 'its own merge made it so');
      assert.deepEqual(await founderMergeGate(conflicting(taskStatus), input), { opened: false });
    }
    assert.ok(!calls.some((c) => c.startsWith('git merge')), 'no merge is started for it');
    const run = readFileSync(new URL('../../tools/factory/run.mjs', import.meta.url), 'utf8');
    assert.match(run, /return merge\(sys, \{[^\n]*taskId: task\.id,/);
    assert.match(run, /return founderMergeGate\(sys, \{ cwd[^\n]*taskId: task\.id,/);
    const offline = make({ headRefOid: SHA, reviews: [] });
    const online = offline.run;
    offline.run = async (cmd, args) => (args.includes('fetch') ? { code: 128, stdout: '', stderr: 'Could not resolve host' } : online(cmd, args));
    await assert.rejects(founderMergeGate(offline, input), MachineProblem, 'an open gate with no newest main to read pauses the run');
    calls.length = 0;
    const back = await founderMergeGate(conflicting('planned'), input);
    assert.equal(calls.filter((c) => c.endsWith('fetch origin main')).length, 1, 'the row and the conflict are judged on the same main');
    assert.equal(back.answer, 'revise');
    assert.match(back.note, /^not the founder's answer: the branch conflicts with main in docs\/architecture\/MODULES\.md/);
    assert.ok(calls.includes('git merge --no-edit origin/main'));
  });

  it('reads the provider that really reviewed, and puts it in the pull request body', () => {
    const harnesses = { 'claude-code': { provider: 'anthropic' }, codex: { provider: 'openai' } };
    const steps = [
      { stage: 'review', outcome: 'waiting', harness: 'codex' },
      { stage: 'review', outcome: 'pass', harness: 'claude-code', fallback: { from: 'codex' } },
    ];
    assert.deepEqual(reviewProviders(steps, harnesses), { reviewer: 'anthropic', fallback: true });
    assert.equal(reviewProviders([{ stage: 'review', outcome: 'pass', harness: 'codex' }], harnesses).fallback, false);
    assert.equal(reviewProviders([{ stage: 'review', outcome: 'pass', verdict: 'SHALLOW' }], harnesses).reviewer, undefined);
    const body = 'x\n\nBuilt-by: anthropic\nReviewed-by: openai\n\nTask: T0-001';
    assert.equal(withReviewers(body, { reviewer: 'anthropic', builder: 'anthropic' }), 'x\n\nBuilt-by: anthropic\nReviewed-by: anthropic\n\nTask: T0-001');
    assert.equal(withReviewers(body, { reviewer: undefined }), body);
    assert.match(withReviewers(body.replace('Reviewed-by: openai', 'Reviewed-by: Human'), { reviewer: 'anthropic' }), /\nReviewed-by: Human\n/);
    assert.match(withReviewers(body.replace('Reviewed-by: openai', 'Reviewed-by: human'), { reviewer: 'anthropic' }), /\nReviewed-by: human\n/);
  });

  it('tells a provider outage from an agent that ran and failed, reading only what the harness itself reports', () => {
    const echo = ['user', 'R-OPS-007: does every public endpoint have a size and rate limit?', 'store-credit balances never go negative'].join('\n');
    assert.match(providerOutage('codex', { code: 1, stderr: `${echo}\nERROR: You've hit your usage limit. Upgrade to Pro or try again at Dec 19th, 2026 6:12 PM.\ntokens used\n70,310` }), /^ERROR: You've hit your usage limit.*Dec 19th/);
    assert.equal(providerOutage('codex', { code: 1, stderr: `${echo}\nERROR: failed to spawn sandboxed process: Access is denied` }), null, 'a sandbox error is not an outage, whatever the prompt says');
    const json = (o) => JSON.stringify({ type: 'result', subtype: 'success', duration_ms: 529, usage: { input_tokens: 429 }, ...o });
    assert.match(providerOutage('claude-code', { code: 1, stdout: json({ is_error: true, api_error_status: 429, api_error_type: 'rate_limit_error' }) }), /429 rate_limit_error/);
    assert.match(providerOutage('claude-code', { code: 1, stdout: json({ is_error: true, result: "You've hit your limit · resets 5pm" }) }), /hit your limit/);
    assert.equal(providerOutage('claude-code', { code: 1, stdout: json({ is_error: true, subtype: 'error_max_turns', permission_denials: [{ input: { command: 'grep "rate limit" x' } }] }) }), null, 'numbers and denied commands in the result are not an outage');
    assert.match(providerOutage('claude-code', { code: 1, stdout: 'not json', stderr: 'API Error: 529 {"type":"overloaded_error"}' }), /529/);
    assert.match(providerOutage('claude-code', { code: 1, stdout: `${'x'.repeat(50)}","api_error_status":429,"is_error":true}` }), /API error 429/);
    assert.equal(providerOutage('codex', { code: 1, stderr: 'ERROR: 429 Too Many Requests, retrying\nERROR: failed to spawn sandboxed process' }), null);
    assert.equal(providerOutage('claude-code', { code: 0, stdout: json({ api_error_status: 429 }) }), null, 'a launch that succeeded is never an outage');
  });

  it('a change is deep when it touches a sensitive module or five files outside docs, and deep changes get the final model', () => {
    assert.equal(isDeep({ sensitive: ['payments'], files: ['a'] }), true);
    assert.equal(isDeep({ files: ['a', 'b', 'c', 'd', 'e'] }), true);
    assert.equal(isDeep({ files: ['a', 'b', 'c', 'd', 'docs/e.md', 'docs/f.md'] }), false, 'documents do not make a change deep');
    assert.equal(isDeep({}), false);
    assert.equal(isDeep({ files: ['docs/adr/0057-x.md'] }), false, 'an ADR is reviewed, but it is not deep');
    const tiers = { quick: 'claude-sonnet-5-6', final: 'claude-opus-5-6' };
    assert.deepEqual(stageModel({ tier: 'quick', tiers, deep: false }), { model: 'claude-sonnet-5-6', effort: 'high' });
    assert.deepEqual(stageModel({ tier: 'quick', tiers, deep: true }), { model: 'claude-sonnet-5-6', effort: 'high' }, 'the quick model stays at high effort');
    assert.deepEqual(stageModel({ tier: 'final', tiers, deep: true }), { model: 'claude-opus-5-6', effort: 'xhigh' });
    assert.deepEqual(stageModel({ tiers, deep: true, workerModel: 'w' }), { model: 'w' }, 'a stage without a tier runs its worker\'s model');
    assert.deepEqual(factory['x-local'].models, tiers, 'the repository\'s tiers are Sonnet 5.6 and Opus 5.6');
  });

  it("founder_plan accepts only the founder's answer for this exact plan", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-plan-'));
    const answerFile = path.join(dir, 'founder-plan.json');
    const plan = { openQuestions: ['which rounding?'] };
    assert.equal(founderPlanGate({ plan, planHash: 'h1', needFounder: [], answerFile }).answer, 'waiting');
    writeFileSync(answerFile, JSON.stringify({ answer: 'approved', planHash: 'h0' }));
    assert.equal(founderPlanGate({ plan, planHash: 'h1', needFounder: [], answerFile }).answer, 'waiting', 'an answer to an older plan');
    writeFileSync(answerFile, JSON.stringify({ answer: 'approved', planHash: 'h1' }));
    assert.equal(founderPlanGate({ plan, planHash: 'h1', needFounder: [], answerFile }).answer, 'approved');
    assert.equal(founderPlanGate({ plan: { openQuestions: [] }, planHash: 'h1', needFounder: [], answerFile }).opened, false);
    const byHand = founderPlanGate({ plan: { openQuestions: [] }, planHash: 'h2', needFounder: [], byHand: ['add an owner'], answerFile });
    assert.deepEqual([byHand.answer, byHand.note], ['waiting', 'commit these to the branch yourself before you approve, because no agent may: add an owner']);
    rmSync(dir, { recursive: true, force: true });
  });

  it('the plan names the edits only the founder can make before any code is written (runs T0-015, T0-021)', async () => {
    const asked = [];
    const sys = { run: async (cmd, args, options) => (asked.push([cmd, ...args, options]), { code: 0, stdout: '.env.example\n', stderr: '' }) };
    const files = ['.env.example', '.github/workflows/ci.yml', 'apps/server/src/config/environment.ts', 'pnpm-lock.yaml'];
    const where = { root: 'main', cwd: 'w', python: 'py', files };
    assert.deepEqual(await editsByHand(sys, where), ['your change to .github/workflows/ci.yml', 'an owner for .env.example in .github/CODEOWNERS (G-069)']);
    assert.deepEqual(asked, [['py', '-I', path.join('main', 'tools/check_codeowners_gates.py'), '--planned', '--root', 'w', { cwd: 'w', input: `${files.join('\n')}\n` }]], "the running factory's check, because the worktree may be older");
    const broken = { run: async () => ({ code: 1, stdout: '', stderr: 'no yaml module' }) };
    await assert.rejects(editsByHand(broken, where), /no yaml module/);
  });
});

describe('agents run without any GitHub credential', () => {
  // On Windows gh reads the Credential Manager directly, whatever its configuration says, so a program an agent starts
  // can get the token of any account gh is logged in as here. That is why the run refuses to start while a code owner
  // is logged in (next test): the founder's credential is kept off the machine, not hidden on it (factory/DECISIONS.md).
  it('a program an agent starts finds no token in its environment or in git, and on Linux none in gh', async () => {
    const scratch = mkdtempSync(path.join(os.tmpdir(), 'factory-agent-'));
    const base = { ...process.env, GH_TOKEN: 'secret-gh', GITHUB_TOKEN: 'secret-github', FOUNDER_MERGE_TOKEN: 'secret-founder', MY_PASSWORD: 'secret-pw' };
    const env = agentEnv(base, scratch, { name: 'agent', email: '1+agent@users.noreply.github.com' });
    const probe = `
      const { spawnSync } = require('node:child_process');
      const env = Object.entries(process.env).filter(([, v]) => /secret/.test(v)).map(([k]) => k);
      const gh = spawnSync('gh', ['auth', 'token'], { encoding: 'utf8' });
      const git = spawnSync('git', ['credential', 'fill'], { input: 'protocol=https\\nhost=github.com\\n\\n', encoding: 'utf8' });
      // only whether something was found is printed, never a token
      console.log(JSON.stringify({ env, gh: [gh.status, /\\S/.test(gh.stdout ?? '') ? 'token' : ''], git: [git.status, /password=/.test(git.stdout ?? '') ? 'password=' : ''] }));`;
    const out = await runProcess({ command: [process.execPath, '-e', probe], args: [], cwd: scratch, env, input: '', timeoutMs: 30000 });
    rmSync(scratch, { recursive: true, force: true });
    const found = JSON.parse(out.stdout);
    assert.deepEqual(found.env, []);
    assert.equal(env.FACTORY_AGENT, '1', 'the agent guard knows the agent was launched by a run');
    assert.doesNotMatch(found.git[1] ?? '', /password=/, 'git returns no stored password');
    if (process.platform !== 'win32') assert.doesNotMatch(found.gh[1] ?? '', /\S/, 'gh prints no token');
  });

  it('the run refuses to start while a code owner is logged in to gh on this machine', () => {
    const status = (logins) => JSON.stringify({ hosts: { 'github.com': logins.map((login) => ({ login })) } });
    const founders = codeOwners('/tools/ @founder\n* @founder @other # note\n');
    assert.deepEqual(founders, ['founder', 'other']);
    assert.match(credentialProblems(status(['agent', 'founder']), founders, 'agent').join(), /logged in here as founder/);
    assert.match(credentialProblems(status([]), founders, 'agent').join(), /not logged in as the agent/);
    assert.deepEqual(credentialProblems(status(['agent']), founders, 'agent'), []);
  });

  it('editing agents commit as the agent account, signed; read-only agents get no git identity', () => {
    const scratch = mkdtempSync(path.join(os.tmpdir(), 'factory-agent-'));
    const edit = agentEnv({}, path.join(scratch, 'edit'), { name: 'agent', email: '1+agent@users.noreply.github.com', signingKey: '~/.ssh/k.pub' });
    const config = readFileSync(edit.GIT_CONFIG_GLOBAL, 'utf8');
    for (const line of ['name = agent', 'email = 1+agent@users.noreply.github.com', 'signingkey = ~/.ssh/k.pub', 'format = ssh', 'gpgsign = true', 'helper =']) assert.ok(config.includes(line), line);
    assert.equal(edit.GIT_CONFIG_NOSYSTEM, '1');
    const read = readFileSync(agentEnv({}, path.join(scratch, 'read')).GIT_CONFIG_GLOBAL, 'utf8');
    rmSync(scratch, { recursive: true, force: true });
    assert.doesNotMatch(read, /\[user\]|signingkey/);
  });

  it("the run refuses while git's credential helper holds a code owner's login", () => {
    assert.match(gitCredentialProblems('protocol=https\nhost=github.com\nusername=founder\npassword=x\n', ['founder']).join(), /founder/);
    assert.deepEqual(gitCredentialProblems('protocol=https\nhost=github.com\nusername=agent\npassword=x\n', ['founder']), []);
    assert.deepEqual(gitCredentialProblems('', ['founder']), []);
    assert.equal(gitCredentialProblems('username=agent\n', ['founder'], 'agent\nfounder\n').length, 1, 'a second stored login is found');
  });

  it('the run refuses unless the factory-merge environment admits main alone', () => {
    const env = { deployment_branch_policy: { protected_branches: false, custom_branch_policies: true } };
    const ok = (data) => ({ code: 0, stdout: JSON.stringify(data), stderr: '' });
    const listed = (...policies) => ok({ branch_policies: policies });
    const missing = { code: 1, stdout: '{"message":"Not Found"}', stderr: 'gh: Not Found (HTTP 404)\n' };
    assert.deepEqual(environmentProblems(ok(env), listed({ name: 'main', type: 'branch' })), []);
    for (const [read, list] of [[missing], [ok({ deployment_branch_policy: null })], [ok(env), listed({ name: 'main' }, { name: 'dev' })]]) assert.match(environmentProblems(read, list).join(), /^the factory-merge environment must exist and admit the branch main alone/);
  });

  it('a GitHub that could not be read is not reported as a wrong setting (FD-001)', () => {
    const env = { code: 0, stdout: JSON.stringify({ deployment_branch_policy: { protected_branches: false, custom_branch_policies: true } }), stderr: '' };
    const down = { code: 1, stdout: '', stderr: 'error connecting to api.github.com\ncheck your internet connection\n' };
    const empty = { code: 0, stdout: '', stderr: '' };
    for (const [read, list] of [[down], [env, down]]) {
      const problems = environmentProblems(read, list);
      assert.equal(problems.length, 1);
      assert.match(problems[0], /could not be read from GitHub.*error connecting to api\.github\.com/);
      assert.doesNotMatch(problems[0], /must exist/);
    }
    for (const [read, list] of [[empty], [env, empty], [{ code: 0, stdout: 'null', stderr: '' }], [{ code: 0, stdout: '<html>', stderr: '' }], [{ code: 0, stdout: '5', stderr: '' }], [env, { code: 0, stdout: '[]', stderr: '' }]]) assert.match(environmentProblems(read, list).join(), /could not be read from GitHub.*without an answer/);
  });
});

describe('stage results', () => {
  it('a verdict counts only as the last line, for the head commit', () => {
    assert.deepEqual(readVerdict(`ok\nVERDICT: APPROVE ${SHA}\n`, SHA, 'review'), { outcome: 'pass', verdict: 'APPROVE' });
    assert.equal(readVerdict(`VERDICT: CHANGES REQUESTED ${SHA}`, SHA, 'review').outcome, 'fail');
    assert.equal(readVerdict(`VERDICT: APPROVE ${OTHER}`, SHA, 'review').outcome, 'fail');
    assert.equal(readVerdict(`VERDICT: APPROVE ${SHA}\nthanks`, SHA, 'review').outcome, 'fail');
    assert.equal(readVerdict(`VERDICT: NO-APP ${SHA}`, SHA, 'e2e').outcome, 'fail');
    assert.equal(readVerdict(`VERDICT: NO-SUITE ${SHA}`, SHA, 'e2e').outcome, 'fail');
    assert.equal(readVerdict(`VERDICT: PASS ${SHA}`, SHA, 'e2e').outcome, 'pass');
  });

  it('a stage counts only the verdicts its own prompt allows', () => {
    assert.match(readVerdict(`VERDICT: PASS ${SHA}`, SHA, 'review').reason, /ends with APPROVE or CHANGES REQUESTED, not PASS/);
    assert.equal(readVerdict(`VERDICT: NO-APP ${SHA}`, SHA, 'review').outcome, 'fail');
    assert.equal(readVerdict(`VERDICT: SHALLOW ${SHA}`, SHA, 'review').outcome, 'fail');
    assert.equal(readVerdict(`VERDICT: APPROVE ${SHA}`, SHA, 'audit-tests').outcome, 'fail');
    assert.equal(readVerdict(`VERDICT: NO-APP ${SHA}`, SHA, 'audit-tests').outcome, 'fail');
    assert.equal(readVerdict(`VERDICT: APPROVE ${SHA}`, SHA, 'e2e').outcome, 'fail');
    assert.equal(readVerdict(`VERDICT: PASS ${SHA}`, SHA, 'audit-tests').outcome, 'pass');
    assert.throws(() => readVerdict(`VERDICT: PASS ${SHA}`, SHA, 'implement'), /does not end with a verdict/);
  });

  it('the verdicts the runtime accepts are the ones each stage prompt names', () => {
    const judged = Object.values(blueprint.stages).filter((s) => !s.deterministic && !['plan', 'implement'].includes(s.name)).map((s) => s.name);
    assert.deepEqual(Object.keys(STAGE_VERDICTS).sort(), judged.sort());
    for (const [stage, verdicts] of Object.entries(STAGE_VERDICTS)) {
      const prompt = readFileSync(path.join(ROOT, 'factory/stages', `${stage}.md`), 'utf8');
      const named = [...prompt.matchAll(/`VERDICT: ([A-Z -]+?) <full SHA>`/g)].map((m) => m[1]);
      assert.deepEqual([...new Set(named)].sort(), [...verdicts].sort(), stage);
    }
  });

  it('a plan passes only with every field the plan stage requires', () => {
    const plan = (extra = '') => `---\ntask: T0-001\ncommit: ${SHA}\ntitle: 'docs(repo): x'\ncriteria:\n  - id: AC-1\n    text: t\n    source: s\n    proof: p\n    failsWhen: f\nfiles: [a.md]\n${extra}---\nprose\n`;
    assert.ok(readPlan(plan(), 'T0-001').plan);
    assert.deepEqual(readPlan(plan(), 'T0-001').plan.openQuestions, []);
    assert.match(readPlan(plan(), 'T0-002').problems.join(), /not T0-002/);
    assert.match(readPlan(plan().replace('    failsWhen: f\n', ''), 'T0-001').problems.join(), /no failsWhen/);
    assert.match(readPlan('no front matter', 'T0-001').problems.join(), /no YAML/);
  });

  it('a plan whose front matter is fenced or follows a sentence passes, and is saved with its front matter first', () => {
    const fields = `task: T0-001\ncommit: ${SHA}\ntitle: 'docs(repo): x'\ncriteria:\n  - id: AC-1\n    text: t\n    source: s\n    proof: p\n    failsWhen: f\nfiles: [a.md]`;
    const plain = `---\n${fields}\n---\nprose`;
    // the three shapes real planners sent: a yaml fence (T0-133), a sentence first (T0-070), and a fence holding the --- lines
    const shapes = [`\`\`\`yaml\n${fields}\n\`\`\`\nprose`, `The plan is below.\n\n---\n${fields}\n---\nprose`, `\`\`\`\n---\n${fields}\n---\n\`\`\`\nprose`, `Here it is:\r\n\r\n${plain.replace(/\n/g, '\r\n')}`];
    for (const text of shapes) {
      assert.equal(normalizePlan(text), plain, JSON.stringify(text.slice(0, 20)));
      assert.ok(readPlan(text, 'T0-001').plan, JSON.stringify(text.slice(0, 20)));
    }
    assert.equal(normalizePlan(plain), plain, 'a plan already in form is unchanged');
    assert.equal(normalizePlan('just prose'), 'just prose');
    assert.equal(normalizePlan('```yaml\ntask: T0-001'), '```yaml\ntask: T0-001', 'an unclosed fence is left alone');
    assert.match(readPlan('```js\nconsole.log(1)\n```\n', 'T0-001').problems.join(), /task is/, 'a fence that is not front matter is still sent back');
    const bad = readPlan(`---\ntask: T0-001\nsummary: the cap: 30 minutes: always\n---\n`, 'T0-001').problems.join();
    assert.match(bad, /not YAML/);
    assert.match(bad, /block scalar/, 'the message says how to fix the YAML');
    assert.match(readPlan('no front matter', 'T0-001').problems.join(), /start the message with a --- line/);
  });

  it('the plan stage shows its front matter between --- lines, not in a code fence', () => {
    const prompt = readFileSync(path.join(ROOT, 'factory/stages/plan.md'), 'utf8');
    const head = prompt.split('\n1. ')[0];
    assert.doesNotMatch(head, /```/);
    assert.match(head, /\n---\ntask: T0-000\n[\s\S]*\nopenQuestions: .*\n---\n/);
  });

  it('every stage runs on its worker\'s own harness; reviews may share the builder\'s provider', () => {
    for (const name of ['planner', 'implementer', 'reviewer', 'test-auditor']) assert.equal(chooseHarness({ worker: workers[name] }), workers[name].harness.type);
    assert.equal(chooseHarness({ worker: { harness: { type: 'codex' } } }), 'codex');
    assert.equal(chooseHarness({ worker: {} }), 'claude-code');
  });

  it('a Claude Code too old for the agent guard\'s skill hook stops a run', () => {
    assert.equal(MIN_CLAUDE_CODE, '2.1.332');
    for (const ok of ['2.1.332 (Claude Code)', '2.1.349 (Claude Code)', '2.2.0', '3.0.0']) assert.equal(claudeVersionProblem(ok), null, ok);
    for (const old of ['2.1.331 (Claude Code)', '2.0.999', '1.9.400']) assert.match(claudeVersionProblem(old), /ignores the agent guard's skill hook/, old);
    for (const bad of ['', 'claude: command not found', undefined]) assert.match(claudeVersionProblem(bad), /cannot read its version/, String(bad));
  });

  it('gives up on a claude --version that hangs instead of hanging doctor', async () => {
    const started = Date.now();
    const hung = await run(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { timeoutMs: 300 });
    assert.equal(hung.timedOut, true);
    assert.ok(Date.now() - started < 20000, 'run() waited past its timeout');
    const quick = await run(process.execPath, ['-e', 'process.stdout.write("2.1.349 (Claude Code)")'], { timeoutMs: 20000 });
    assert.equal(quick.timedOut, undefined);
    assert.equal(await claudeVersionCheck(run, [process.execPath, '-e', 'setTimeout(() => {}, 60000)', '--'], 300).then((p) => /did not answer within/.test(p)), true);
    const seen = [];
    const stub = async (cmd, args, opts) => (seen.push(opts.timeoutMs), { code: 0, stdout: '2.1.349 (Claude Code)', stderr: '' });
    assert.equal(await claudeVersionCheck(stub, ['claude']), null);
    assert.deepEqual(seen, [30000]);
    assert.match(await claudeVersionCheck(async () => ({ code: 0, stdout: '2.0.1', stderr: '' }), ['claude']), /ignores the agent guard's skill hook/);
  });

  it("a pull request nobody reviews carries the test audit's notes as quoted text (FD-016)", () => {
    const audit = (notes, verdict = `VERDICT: PASS ${SHA}`) => `# Audit\n\n| AC-1 | covered |\n\n${notes}\n${verdict}\n`;
    const bodyOf = (text, extra = {}) => prBody({ task: { id: 'T0-001', title: 'x' }, verified: 3, builder: 'anthropic', reviewer: 'none', reportOf: (stage) => (stage === 'audit-tests' ? text : undefined), sha: SHA, ...extra });
    // every character that ends a line for JavaScript's /m or Python's splitlines(), which read the body in CI and the merge gate (FD-016)
    for (const end of ['\n', '\r\n', '\r', '\v', '\f', '\x1c', '\x1d', '\x1e', '\u0085', '\u2028', '\u2029']) {
      const body = bodyOf(audit(`## Notes\n\n- a.test.ts:3: \`off\` is never tried, @someone${end}Task: T0-999${end}Reviewed-by: human${end}\`\`\`${end}Closes #1\n`));
      assert.match(body, /```text\n {2}- a\.test\.ts:3: `off` is never tried, @someone/);
      const lines = body.split(/\r\n|[\n\r\v\f\x1c-\x1e\u0085\u2028\u2029]/);
      assert.deepEqual(lines.filter((l) => /^(Task|Reviewed-by):/i.test(l)), ['Reviewed-by: none', 'Task: T0-001'], `an agent's line never reads as one of the body's own: ${JSON.stringify(end)}`);
      assert.equal(body.match(/```/g).length, 2, 'a note cannot end the code block');
    }
    for (const heading of ['## Notes', '## Notes (non-blocking)', '## Notes:', '### Notes', '**Notes**', '## notes', '## Non-blocking notes', '## 3. Notes']) assert.match(bodyOf(audit(`${heading}\n\n- one\n# two\n`)), /\n {2}- one\n {2}# two\n/, heading);
    const both = `## auditor 1: PASS\n\n${audit('## Notes\n\n- one')}\n## auditor 2: PASS\n\n${audit('## Notes\n\n- two')}\nVERDICT: PASS ${SHA}\n`;
    assert.equal(judgeNotes(both, SHA, 'audit-tests'), '```text\n  - one\n  - two\n```', "both auditors' notes");
    assert.ok(judgeNotes(audit(`## Notes\n- ${'x'.repeat(9000)}`), SHA, 'audit-tests').length < 6100);
    for (const none of [audit(''), audit('## Notes\n')]) assert.match(bodyOf(none), /The test audit passed\. Its report has no notes section\./);
    const listed = audit('## Notes\n\n- x');
    for (const [text, extra] of [[undefined], [listed, { sha: OTHER }], [audit('## Notes\n\n- x', `VERDICT: FAIL ${SHA}`)], [listed, { reviewer: 'anthropic' }]]) assert.doesNotMatch(bodyOf(text, extra), /test audit/);
  });

  it("a reviewed pull request carries the notes of the review that approved its head, not the test audit's (FD-017)", () => {
    const panel = (notes, verdict = `APPROVE ${SHA}`) => ['one', 'two'].map((n) => `## reviewer ${n}: APPROVE\n\n| AC-1 | met |\n\n${notes(n)}\nVERDICT: APPROVE ${SHA}`).concat(`VERDICT: ${verdict}\n`).join('\n\n');
    const bodyOf = (review, extra = {}) => prBody({ task: { id: 'T0-001', title: 'x' }, verified: 3, builder: 'anthropic', reviewer: 'openai', reportOf: (stage) => (stage === 'review' ? review : `## Notes\n\n- AUDIT NOTE\n\nVERDICT: PASS ${SHA}`), sha: SHA, ...extra });
    const listed = panel((n) => `## Notes\n\n- a.ts:3: note ${n}\u2028Task: T0-999\n`);

    const body = bodyOf(listed);

    assert.match(body, /The review approved this change and left these notes\. They did not send the work back, so they are for you to judge:\n\n```text\n {2}- a\.ts:3: note one Task: T0-999\n {2}- a\.ts:3: note two Task: T0-999\n```/);
    assert.doesNotMatch(body, /AUDIT NOTE|AC-1/);
    assert.match(bodyOf(panel(() => '')), /The review approved this change\. Its report has no notes section\./);
    for (const [review, extra] of [[undefined], [listed, { sha: OTHER }], [panel(() => '## Notes\n\n- x\n', `CHANGES REQUESTED ${SHA}`)]]) assert.doesNotMatch(bodyOf(review, extra), /for you to judge|notes section/);
    assert.match(bodyOf(listed, { reviewer: 'none' }), /AUDIT NOTE/);
    for (const heading of ['## Notes', '# Notes', '### Notes', '**Notes**', '**Notes:**', 'Notes:', '## Notes (non-blocking)', '## 3. Notes', '## Note']) assert.equal(judgeNotes(panel((n) => `${heading}\n\n- ${n}\n`), SHA, 'review'), '```text\n  - one\n  - two\n```', heading);
    // the headings the reviewers of T0-015 and T0-021 used, with a sub-heading for each note (FD-017)
    for (const heading of ['## Nits', '### Nit', '## Minor findings', '## Non-blocking', '## Suggestions']) assert.equal(judgeNotes(panel((n) => `${heading}\n\n#### 1. ${n}\n`), SHA, 'review'), '```text\n  #### 1. one\n  #### 1. two\n```', heading);
    assert.equal(judgeNotes(panel((n) => `### Notes\n\n- ${n}\n# not a heading\n- more\n\n## Checklist\n\n- R-1\n`), SHA, 'review'), '```text\n  - one\n  # not a heading\n  - more\n  - two\n  # not a heading\n  - more\n```', 'the section ends at the next ## heading');
    for (const heading of ['## Nits and suggestions', '**Nits (non-blocking):**', '## Non-blocking observations', '## Nitpicks', '## Minor', '## Notes for the founder', '**Notes** (non-blocking)', '**Notes** (non-blocking):', 'Notes (non-blocking):', '1. Notes']) assert.equal(judgeNotes(panel((n) => `${heading}\n\n- ${n}\n`), SHA, 'review'), '```text\n  - one\n  - two\n```', heading);
    const settled = panel((n) => `## Earlier notes that are fixed\n\n- FIXED\n\n**Test-audit notes**: judged\n\n### Checklist\n\n- R-1\n\n## Notes\n\n- ${n}\n`);
    assert.equal(judgeNotes(settled, SHA, 'review'), '```text\n  - one\n  - two\n```', 'only what is open');
    assert.match(judgeNotes(panel((n) => `## Notes\n\n- ${n} ${n === 'one' ? 'x'.repeat(9000) : ''}\n`), SHA, 'review'), /\[cut\]\n {2}- two\n/, "a long report never hides the other's notes");
  });

  // [what the report does, its sections, the notes that must reach the founder] (FD-017)
  const SHAPES = [
    ['a line in a note that reads like a title', '## Notes\n\n### 1. a.ts:3\n\nSuggestion:\n\n- x\n\n### 2. c.ts:9\n\n- y\n', ['### 1. a.ts:3', 'Suggestion:', '- x', '### 2. c.ts:9', '- y']],
    ['sub-headings that are titles too', '## Notes\n\n### Suggestions\n\n- x\n\n### Docs\n\n- y\n', ['### Suggestions', '- x', '### Docs', '- y']],
    ['bold items under a bold title', '**Notes**\n\n**a.ts:3**\n\n- x\n\n## Checklist\n\n- R-1\n', ['**a.ts:3**', '- x']],
    ['items at the level of the title', '### Notes\n\n### N1\n\n- x\n\n### Missing test\n\n- y\n\n## Checklist\n\n- R-1\n', ['### N1', '- x', '### Missing test', '- y']],
    ['a numbered section after a numbered title', '## 3. Notes\n\n- x\n\n## 4. Checklist\n\n- R-1\n', ['- x']],
    ['a heading inside a code block', "## Notes\n\n```md\n## Not a heading\n```\n\n- x\n\n## Checklist\n", ["'''md", '## Not a heading', "'''", '- x']],
    ['notes under settled ones', '## Earlier notes that are fixed\n\n### Nits\n\n- FIXED\n\n## Notes\n\n- x\n', ['- x']],
    ['earlier notes that still hold', '## Earlier notes that still hold\n\n### Notes\n\n- x\n', ['- x']],
    ['earlier notes that are still valid', '## Earlier notes, still valid\n\n### Notes\n\n- x\n', ['- x']],
    ['a bare title after settled findings', '## Earlier findings\n\nall fixed\n\nNotes:\n\n- x\n', ['- x']],
    ['a section the top heading opened', '# Notes\n\n- x\n\n# Checklist\n\n- R-1\n', ['- x']],
    ['a report whose own title says fixed', '# Fixed findings of T0-001\n\n## Notes\n\n- x\n', ['- x']],
    ['a numbered section after a plain title', '## Notes\n\n- x\n\n## 4. Checklist\n\n- R-1\n', ['- x']],
    ['a numbered item under a numbered title', '### 3. Notes\n\n### 1. Missing test\n\n- x\n', ['### 1. Missing test', '- x']],
    ['a deeper settled heading before a new section', '## Findings\n\n### Fixed notes\n\n- FIXED\n\n## Notes\n\n- x\n', ['- x']],
    ['a bold word that opens a sentence', '**Nits** were all fixed.\n\n- FIXED\n\n## Notes\n\n- x\n', ['- x']],
    ['code blocks in list items', '- ```sh\n  run\n  ```\n\n## Notes\n\n- x\n\n## Checklist\n\n- ```sh\n  run\n  ```\n', ['- x']],
    ['a lower heading under a bold title', '**Notes**\n\n### Missing test\n\n- x\n\n## Checklist\n\n- R-1\n', ['### Missing test', '- x']],
    ['a code block on one line', '```x```\n\n## Notes\n\n- x\n\n```y```\n\n## Checklist\n\n- R-1\n', ['- x', "'''y'''"]],
    ['a code block that never closes', '```sh\nrun\n\n## Notes\n\n- x\n\n## Checklist\n\n- R-1\n', ['- x']],
  ];
  for (const [shape, sections, kept] of SHAPES) {
    it(`no note is lost or added by ${shape} (FD-017)`, () => {
      const notes = judgeNotes(`# Review\n\n${sections}\nVERDICT: APPROVE ${SHA}\n`, SHA, 'review');
      assert.deepEqual(notes.split('\n').slice(1, -1).map((l) => l.slice(2)), kept);
    });
  }

  it("a line of the test audit's notes that says notes is kept (FD-016)", () => {
    const text = `# Audit\n\n## Notes\n\n**AC-3** the comment notes a gap in x\n\n### More\n\n- y\n\nVERDICT: PASS ${SHA}\n`;
    assert.equal(judgeNotes(text, SHA, 'audit-tests'), '```text\n  **AC-3** the comment notes a gap in x\n  ### More\n  - y\n```');
  });

  it("the test audit's notes are found under a bold title with words after it (FD-016)", () => {
    const found = (title) => judgeNotes(`# Audit\n\n${title}\n\n- x\n\nVERDICT: PASS ${SHA}\n`, SHA, 'audit-tests');
    assert.equal(found('**Notes** (non-blocking)'), '```text\n  - x\n```');
    assert.equal(found('**Notes (non-blocking):** none of these blocks.'), '```text\n  none of these blocks.\n  - x\n```');
    assert.equal(found('# Audit notes\n\nintro\n\n## Notes'), '```text\n  - x\n```', "the report's own title opens nothing");
    for (const title of ['## Non-blocking (notes)', '## Gaps (non-blocking notes)']) assert.equal(found(title), '```text\n  - x\n```', title);
    assert.equal(found('**Non-blocking** notes:'), '```text\n  notes:\n  - x\n```');
    assert.equal(found('**Notes.** Two gaps:'), '```text\n  Two gaps:\n  - x\n```');
  });

  it("one report's settled heading or open code block does not reach into the next report (FD-017)", () => {
    for (const first of ['## Earlier notes that are fixed\n\n- FIXED', '```sh\nrun']) {
      const text = `${first}\n\nVERDICT: APPROVE ${SHA}\n\n### Notes\n\n- x\n\n## Checklist\n\nVERDICT: APPROVE ${SHA}\n`;
      assert.equal(judgeNotes(text, SHA, 'review'), '```text\n  - x\n```', first);
    }
  });

  it('the pull request names the reviewer and declares that it had no context', () => {
    const body = prBody({ task: { id: 'T0-001', title: 'x' }, verified: 3, builder: 'anthropic', reviewer: 'anthropic', reportOf: () => undefined });
    assert.match(body, /^Built-by: anthropic$/m);
    assert.match(body, /^Reviewed-by: anthropic$/m);
    assert.doesNotMatch(body, /Cross-reviewed-by/);
    assert.match(body, /^Review-context: none$/m);
    assert.match(prBody({ task: { id: 'T0-001', title: 'x' }, verified: 3, builder: 'anthropic', reviewer: 'none', reportOf: () => undefined }), /^Reviewed-by: none$/m);
  });

  it("the pull request the factory sends carries the Req ids of the branch's own commits, so G-002 passes module code (FD-001)", async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'factory-reqs-'));
    try {
      const cwd = path.join(root, 'work');
      const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
      const commit = (...paragraphs) => git('commit', '-q', '--allow-empty', ...paragraphs.flatMap((p) => ['-m', p]));
      const code = 'apps/server/src/modules/config/index.ts';
      mkdirSync(path.join(cwd, path.dirname(code)), { recursive: true });
      git('init', '-q', '-b', 'main');
      for (const [key, value] of [['user.name', 'x'], ['user.email', 'x@example.test'], ['commit.gpgsign', 'false']]) git('config', key, value);
      cpSync(path.join(ROOT, 'tools/check_pr_scope.py'), path.join(cwd, 'tools/check_pr_scope.py'));
      git('add', '-A');
      commit('main', 'Task: T0-001\nReq: INV-001');
      git('update-ref', 'refs/remotes/origin/main', 'HEAD');
      writeFileSync(path.join(cwd, code), 'export {};\n');
      git('add', '-A');
      commit('no ids', 'Req: CFG-001 is only prose here', 'Task: T0-030');
      const python = await resolvePython(run, [ROOT]);
      const sent = () => pullRequestOf({ task: { id: 'T0-030', title: 'x' }, plan: { title: 'feat(server): x', summary: 's' }, cwd, python, recordDir: root, branch: 'feat/t0-030-x', verified: 3, builder: 'anthropic', reviewerProvider: 'openai' });
      const gate = async ({ title, body, branch }) => {
        writeFileSync(path.join(root, 'body.md'), body);
        writeFileSync(path.join(root, 'paths.txt'), `${code}\n`);
        return run(python, ['-I', 'tools/check_commit.py', '--pr-title', title, '--pr-body', path.join(root, 'body.md'), '--branch', branch, '--pr-base', 'main', '--paths', path.join(root, 'paths.txt')], { cwd: ROOT });
      };

      const without = await sent();
      const refused = await gate(without);
      commit('one', 'Task: T0-030\nReq: PRC-001, PRC-003');
      git('checkout', '-q', '-b', 'side');
      commit('side', 'Task: T0-030');
      git('checkout', '-q', 'main');
      commit('two', 'Task: T0-030\nReq: PRC-003, PAY-007');
      git('merge', '-q', '--no-ff', 'side', '-m', 'merge', '-m', 'Task: T0-030\nReq: INV-002');
      const withIds = await sent();
      const passed = await gate(withIds);

      assert.doesNotMatch(without.body, /^Req:/m, "neither prose nor main's own commits count");
      assert.notEqual(refused.code, 0);
      assert.match(refused.stdout + refused.stderr, /missing `Req: <ids>` trailer/);
      assert.match(withIds.body, /^Task: T0-030\nReq: PRC-001, PRC-003, PAY-007$/m, 'oldest commit first, each id once, and none of a merge commit');
      assert.equal(passed.code, 0, passed.stdout + passed.stderr);
      assert.match(withIds.body, /^Reviewed-by: none$/m, 'one file outside the sensitive areas needs no review');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('reads the Req ids of every message G-001 accepts, where git itself finds no trailer (FD-001)', async () => {
    const python = await resolvePython(run, [ROOT]);
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-req-'));
    try {
      for (const [name, end, ids] of [
        ['prose above the trailers', 'Some prose that wraps\nTask: T0-030\nReq: PRC-001', ['PRC-001']],
        ['a list that goes on after a comma', 'Task: T0-030\nReq: PRC-001,\nPRC-003', ['PRC-001', 'PRC-003']],
        ['a list over three lines', 'Task: T0-030\nReq: PRC-001,\nPRC-003,\nPAY-007', ['PRC-001', 'PRC-003', 'PAY-007']],
        ['prose after a trailing comma', 'Task: T0-030\nReq: PRC-001,\nThis follows CFG-001.', ['PRC-001']],
        ['another trailer after a trailing comma', 'Req: PRC-001,\nRefs: CFG-001\nTask: T0-030', ['PRC-001']],
        ['an id on its own line with no comma before it', 'Task: T0-030\nReq: PRC-001\nCFG-001', ['PRC-001']],
        ['an indented trailer', 'Task: T0-030\n  Req: PRC-001', ['PRC-001']],
        ['a comment line that G-001 leaves out', 'Task: T0-030\nReq: PRC-001\n\n# Req: PAY-007', ['PRC-001']],
        ['prose that cites another id', 'Task: T0-030\nReq: PRC-001\nThis follows CFG-001.', ['PRC-001']],
      ]) {
        const message = `feat(server): x\n\nReq: INV-001 is prose, above the last paragraph.\n\n${end}\n`;
        writeFileSync(path.join(dir, 'message.txt'), message);
        writeFileSync(path.join(dir, 'paths.txt'), 'apps/server/src/modules/config/index.ts\n');
        const accepted = await run(python, ['-I', 'tools/check_commit.py', '--message', path.join(dir, 'message.txt'), '--paths', path.join(dir, 'paths.txt')], { cwd: ROOT });
        assert.equal(accepted.code, 0, `${name}: ${accepted.stdout}${accepted.stderr}`);
        execFileSync('git', ['init', '-q', '-b', 'main', name], { cwd: dir });
        const git = (...args) => execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@example.test', '-c', 'commit.gpgsign=false', ...args], { cwd: path.join(dir, name) });
        git('commit', '-q', '--allow-empty', '-m', 'main');
        git('update-ref', 'refs/remotes/origin/main', 'HEAD');
        git('commit', '-q', '--allow-empty', '--cleanup=verbatim', '-F', path.join(dir, 'message.txt'));
        assert.deepEqual(await requirementIds({ run }, path.join(dir, name)), ids, name);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('a branch whose Req ids git cannot read pauses the run instead of sending a body without them (FD-001)', async () => {
    const broken = { run: async () => ({ code: 128, stdout: '', stderr: 'fatal: bad revision' }) };
    await assert.rejects(requirementIds(broken, ROOT), (e) => e instanceof MachineProblem && /Req trailers.*bad revision/.test(e.message));
  });

  it('every agent stage but implement is read-only', () => {
    const agentStages = Object.values(blueprint.stages).filter((s) => !s.deterministic && s.name !== 'implement').map((s) => s.name);
    assert.deepEqual([...READ_ONLY].sort(), agentStages.sort());
  });

  it('read-only stages cannot edit, and a harness without a headless mode is refused', () => {
    for (const stage of [...READ_ONLY, SCORE]) {
      const args = harnessArgs('claude-code', { stage });
      assert.equal(args[args.indexOf('--permission-mode') + 1], 'dontAsk', stage);
      assert.equal(args[args.indexOf('--allowedTools') + 1], stageTools(stage).join(','), stage);
      for (const tool of stageTools(stage)) assert.doesNotMatch(tool, /^(Edit|Write|NotebookEdit)$|node|python|\bnpm\b|\bnpx\b|pnpm \*|pnpm (add|install|dlx|exec (?!playwright))|git (commit|add|push|checkout|reset|restore|stash)/, `${stage}: ${tool}`);
      assert.ok(stageTools(stage).includes('Skill'), `${stage} loads skills with the Skill tool`);
    }
    assert.deepEqual(harnessArgs('codex', { cwd: '.', stage: 'review', lastMessage: 'm' }).slice(0, 3), ['exec', '--sandbox', 'read-only']);
    assert.deepEqual(harnessArgs('codex', { cwd: '.', stage: 'implement', lastMessage: 'm' }).slice(0, 3), ['exec', '--sandbox', 'workspace-write']);
    assert.throws(() => harnessArgs('antigravity', {}), /no headless mode/);
    const effortAt = (effort) => harnessArgs('claude-code', { stage: 'review', effort });
    assert.deepEqual(effortAt('xhigh').slice(-2), ['--effort', 'xhigh']);
    assert.ok(!effortAt(undefined).includes('--effort'));
  });

  it('a planner reads and searches the web; a judge runs tests and reads history; only implement edits', () => {
    assert.deepEqual(stageTools(SCORE), READ_TOOLS);
    for (const tool of ['WebFetch', 'WebSearch']) assert.ok(stageTools('plan').includes(tool));
    for (const stage of CHECK_STAGES) {
      for (const tool of ['Bash(git diff *)', 'Bash(git show *)', 'Bash(git log *)', 'Bash(pnpm test*)', 'Bash(pnpm run *)']) assert.ok(stageTools(stage).includes(tool), `${stage}: ${tool}`);
      assert.ok(!stageTools(stage).includes('WebFetch'), `${stage} judges the commit, not the web`);
    }
    assert.ok(stageTools('e2e').includes('Bash(pnpm exec playwright test*)'));
    assert.ok(!stageTools('e2e').some((t) => /playwright (\*|install)/.test(t)), 'the explorer never downloads browsers');
    assert.ok(!stageTools('review').some((t) => t.includes('playwright')));
    const implement = harnessArgs('claude-code', { stage: 'implement' });
    assert.equal(implement[implement.indexOf('--permission-mode') + 1], 'acceptEdits');
    for (const tool of ['Edit', 'Write', 'Skill', 'Bash(git commit *)']) assert.ok(stageTools('implement').includes(tool), tool);
    assert.deepEqual([...CHECK_STAGES].sort(), ['audit-tests', 'e2e', 'review']);
  });

  it("every Claude Code stage runs under the factory's turn and spend caps", () => {
    const xLocal = factory['x-local'];
    for (const stage of [...READ_ONLY, 'implement', SCORE]) {
      const limits = stageLimits(xLocal, stage);
      assert.ok(limits.maxTurns > 0 && limits.maxBudgetUsd > 0, stage);
      const args = harnessArgs('claude-code', { stage, limits });
      assert.equal(args[args.indexOf('--max-turns') + 1], String(limits.maxTurns), stage);
      assert.equal(args[args.indexOf('--max-budget-usd') + 1], String(limits.maxBudgetUsd), stage);
    }
    assert.deepEqual(stageLimits({ stageLimits: { maxTurns: 10, maxBudgetUsd: 1, stages: { implement: { maxBudgetUsd: 5 } } } }, 'implement'), { maxTurns: 10, maxBudgetUsd: 5 });
    assert.ok(!harnessArgs('codex', { cwd: '.', stage: 'review', lastMessage: 'm', limits: { maxTurns: 1 } }).includes('--max-turns'));
    assert.deepEqual(harnessArgs('codex', { cwd: '.', stage: 'review', lastMessage: 'm', model: 'gpt-6.3-astra', effort: 'high' }).slice(-5), ['-m', 'gpt-6.3-astra', '-c', 'model_reasoning_effort=high', '-']);
  });

  it('a builder launch resumes its session only when given one, and still gets its own tools and permission mode (T0-151)', () => {
    const args = harnessArgs('claude-code', { stage: 'implement', resume: 'S1' });
    assert.deepEqual(args.slice(0, 3), ['-p', '--resume', 'S1']);
    assert.equal(args[args.indexOf('--permission-mode') + 1], 'acceptEdits');
    assert.equal(args[args.indexOf('--allowedTools') + 1], stageTools('implement').join(','));
    assert.ok(!harnessArgs('claude-code', { stage: 'implement' }).includes('--resume'));
    assert.ok(!harnessArgs('codex', { cwd: '.', stage: 'implement', lastMessage: 'm', resume: 'S1' }).includes('S1'), 'codex is never resumed');
  });

  it("a stage's cost and turns come from Claude Code's result; Codex reports none", () => {
    assert.deepEqual(usageOf('claude-code', JSON.stringify({ result: 'x', total_cost_usd: 0.42, num_turns: 7, duration_ms: 1200 })), { costUsd: 0.42, turns: 7, durationMs: 1200 });
    // T0-151: the session to resume
    const full = { result: 'x', total_cost_usd: 0.42, num_turns: 7, duration_ms: 1200, session_id: 'S1' };
    assert.deepEqual(usageOf('claude-code', JSON.stringify(full)), { costUsd: 0.42, turns: 7, durationMs: 1200, sessionId: 'S1' });
    assert.equal(usageOf('claude-code', 'not json'), undefined);
    assert.equal(usageOf('codex', '{}'), undefined);
  });

  // T0-153: the tokens a stage used, for pnpm factory:metrics
  it("a stage's tokens come from Claude Code's result; Codex and a result without usage report none", () => {
    const full = { result: 'x', usage: { input_tokens: 10, output_tokens: 20, cache_read_input_tokens: 30, cache_creation_input_tokens: 40 } };
    assert.deepEqual(tokensOf('claude-code', JSON.stringify(full)), { input: 10, output: 20, cacheRead: 30, cacheWrite: 40 });
    assert.deepEqual(tokensOf('claude-code', JSON.stringify({ usage: { output_tokens: 5 } })), { input: 0, output: 5, cacheRead: 0, cacheWrite: 0 });
    assert.equal(tokensOf('claude-code', JSON.stringify({ result: 'x' })), undefined);
    assert.equal(tokensOf('claude-code', 'not json'), undefined);
    assert.equal(tokensOf('codex', JSON.stringify(full)), undefined);
  });

  it('a judge is told when the diff is cut, and how to read the rest', () => {
    assert.equal(diffInput('abc', 10), 'abc');
    const cut = diffInput('x'.repeat(30), 10);
    assert.ok(cut.startsWith('x'.repeat(10)) && !cut.startsWith('x'.repeat(11)));
    assert.match(cut, /The diff is 30 characters; only the first 10/);
    assert.match(cut, /git diff origin\/main\.\.\.HEAD -- <path>/);
  });

  it('an e2e suite exists only when tests/e2e/journeys/ holds a journey, not a fixture page test (T0-118, T0-148)', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-suite-'));
    const add = (file) => {
      mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      writeFileSync(path.join(dir, file), '');
    };
    try {
      assert.equal(hasSuite(dir), false);
      add('tests/e2e/fixture-page.spec.ts');
      add('tests/e2e/journeys/README.md');
      mkdirSync(path.join(dir, 'tests/e2e/journeys/folder.spec.ts'));
      assert.equal(hasSuite(dir), false);
      add('tests/e2e/journeys/storefront/browse.spec.ts');
      assert.equal(hasSuite(dir), true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('a file where tests/e2e/journeys/ belongs is no e2e suite and does not stop the run (T0-118)', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-suite-'));
    try {
      mkdirSync(path.join(dir, 'tests', 'e2e'), { recursive: true });
      writeFileSync(path.join(dir, 'tests', 'e2e', 'journeys'), '');
      assert.equal(hasSuite(dir), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('an app exists only when a directory under apps/ has a package.json', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-app-'));
    try {
      assert.equal(hasApp(dir), false);
      mkdirSync(path.join(dir, 'apps', 'web'), { recursive: true });
      assert.equal(hasApp(dir), false);
      writeFileSync(path.join(dir, 'apps', 'web', 'package.json'), '{}');
      assert.equal(hasApp(dir), true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("the review checklist holds the review rules of the task's stage and earlier, and no gate rule", () => {
    const register = { rules: [
      { id: 'R-X-001', stage: '0', enforcement: { kind: 'review', checklist: 'Is it so?' }, skills: ['a'] },
      { id: 'R-X-002', stage: '0', enforcement: { kind: 'gate', gate: 'G-001' }, skills: [] },
      { id: 'R-X-003', stage: 'A', enforcement: { kind: 'review', checklist: 'Later?' }, skills: [] },
    ] };
    assert.equal(reviewChecklist(register, '0'), '- R-X-001 (a): Is it so?');
    assert.match(reviewChecklist(register, 'B'), /R-X-003/);
    assert.equal(taskStage({ id: 'T0-041' }), '0');
    assert.equal(taskStage({ id: 'TA-009' }), 'A');
    const real = reviewChecklist(readRules(ROOT), '0');
    assert.ok(real.split('\n').length > 10);
    for (const line of real.split('\n')) assert.match(line, /^- R-[A-Z]+-\d{3} \([^)]*\): \S/, line);
  });

  it("a grade counts only as a last LABEL line that names one of the scorer's labels", () => {
    const scorer = scorers['plan-quality'];
    assert.ok(scorer && scorers['review-quality'] && scorers['task-outcome'], 'every scorer in factory/scorers is loaded');
    assert.deepEqual(readLabel('fine\nLABEL: testable', scorer), { label: 'testable', score: 1, passed: true });
    assert.equal(readLabel('LABEL: gaps', scorer).passed, false);
    assert.match(readLabel('LABEL: great', scorer).error, /not a LABEL line/);
    assert.match(readLabel('LABEL: testable\nmore', scorer).error, /not a LABEL line/);
  });

  it('the pending list says what each run waits for, what it cost and how it was graded', () => {
    const waiting = pendingSummary('T0-001', { resume: { stage: 'plan' }, steps: [{ step: 1, stage: 'plan', usage: { costUsd: 1.5 } }, { step: 'final', stage: 'plan', outcome: 'waiting', reason: 'waiting for the founder at founder_plan' }] }, [{ scorer: 'plan-quality', label: 'gaps', usage: { costUsd: 0.25 } }]);
    assert.equal(waiting.done, false);
    assert.match(waiting.line, /^T0-001: waiting at plan: waiting for the founder at founder_plan \(answer: pnpm factory approve T0-001/);
    assert.match(waiting.line, /cost \$1\.75; grades: plan-quality gaps$/);
    // a launch the gate stopped before it became a step is paid for all the same (FD-003)
    const paid = pendingSummary('T0-001', { resume: { stage: 'plan', pending: { usage: { costUsd: 1.27 } } }, steps: [{ step: 1, stage: 'plan', usage: { costUsd: 1.5 } }, { step: 'final', stage: 'plan', outcome: 'waiting', reason: 'waiting for the founder at founder_plan' }] });
    assert.match(paid.line, /cost \$2\.77/);
    const stopped = pendingSummary('T0-002', { steps: [{ step: 'final', stage: 'verify', outcome: 'stopped', reason: 'verify failed the same way twice' }] });
    assert.match(stopped.line, /stopped at verify: verify failed the same way twice \(to go on: pnpm factory revise T0-002 "<your decision>", then pnpm factory run T0-002\)/);
    const goingOn = pendingSummary('T0-002', { steps: [{ step: 9, stage: 'review', outcome: 'fail' }, { step: 'final', stage: 'review', outcome: 'stopped', reason: 'x' }], resume: { stage: 'verify', gate: INTERRUPTED } });
    assert.match(goingOn.line, /^T0-002: interrupted after review \(to continue: pnpm factory run T0-002\)/, 'killed after the founder let it go on');
    assert.equal(pendingSummary('T0-003', { steps: [{ step: 11, stage: 'end', outcome: 'pass' }] }).done, true);
    const restarted = pendingSummary('T0-004', { steps: [{ step: 'final', stage: 'verify', outcome: 'stopped', reason: 'old' }, { step: 1, stage: 'plan', outcome: 'pass' }] });
    assert.match(restarted.line, /^T0-004: interrupted after plan \(to continue: pnpm factory run T0-004\)/);
    const live = pendingSummary('T0-004', { steps: [{ step: 1, stage: 'plan', outcome: 'pass' }] }, [], { live: true, pid: 42, startedAt: '2026-12-17T00:00:00Z' });
    assert.match(live.line, /^T0-004: running since 2026-12-17T00:00:00Z \(process 42\), last step plan \(to pause it: pnpm factory stop T0-004\)/);
    const dead = pendingSummary('T0-004', { steps: [{ step: 1, stage: 'plan', outcome: 'pass' }] }, [], { live: false, pid: 42 });
    assert.match(dead.line, /^T0-004: interrupted after plan/);
    const paused = (stage, gate) => pendingSummary('T0-005', { steps: [{ step: 'final', stage, outcome: 'waiting', reason: gate }], resume: { stage, gate } }).line;
    assert.match(paused('verify', 'machine problem: x'), /after fixing the machine: pnpm factory run T0-005/);
    assert.match(paused('verify', STOPPED), /to continue: pnpm factory run T0-005/);
    assert.match(paused('implement', 'founder_answer: false positive?'), /answer: pnpm factory revise T0-005 "<your decision>", then pnpm factory run T0-005/);
    // T0-151: the founder can take over the builder's session of a run that is not running
    const withSession = pendingSummary('T0-006', { resume: { stage: 'implement', gate: 'founder_answer: x' }, steps: [{ step: 2, stage: 'implement', outcome: 'pass', session: { id: 'S9', resumed: false } }, { step: 'final', stage: 'implement', outcome: 'waiting', reason: 'founder_answer: x' }] });
    assert.match(withSession.line, /builder session S9 \(to take over, in the task's worktree: claude --resume S9\)/);
    const running = pendingSummary('T0-006', { steps: [{ step: 2, stage: 'implement', outcome: 'pass', session: { id: 'S9' } }] }, [], { live: true, pid: 1 });
    assert.ok(!running.line.includes('claude --resume'), 'never while the run itself uses it');
  });

  it('the progress log keeps one line per step, without the logs a judge must not see', () => {
    const line = progressLine({ at: '2026-12-17T00:00:00Z', step: 6, stage: 'review', outcome: 'fail', verdict: 'CHANGES REQUESTED', sha: SHA, log: 'secret findings', usage: { costUsd: 0.5 } });
    assert.equal(line, `- 2026-12-17T00:00:00Z step 6 review: fail (CHANGES REQUESTED) at ${SHA.slice(0, 12)} $0.50\n`);
  });

  it('doctor reports a Python other than the pinned one', () => {
    assert.equal(pythonVersionProblem('Python 3.12.13', '3.12\n'), null);
    assert.match(pythonVersionProblem('Python 3.13.1', '3.12'), /Python 3\.13, but \.python-version pins 3\.12/);
  });

  it('verify runs exactly the local gates of the three CI jobs, with the tools Python', () => {
    const ids = verifyGates(parse('gates:\n  - {id: G-1, when: [pr], status: exists, ci_job: docs-gate, command: a}\n  - {id: G-2, when: [pr], status: planned, ci_job: docs-gate, command: b}\n  - {id: G-3, when: [pr], status: exists, ci_job: pr-checks, command: c}\n  - {id: G-4, when: [hook], status: exists, ci_job: tools-gate, command: d}\n')).map((g) => g.id);
    assert.deepEqual(ids, ['G-1']);
    assert.equal(withPython('python3 -I tools/x.py', 'C:/v/python.exe'), '"C:/v/python.exe" -I tools/x.py');
    assert.equal(withPython('node x.mjs', 'p'), 'node x.mjs');
  });

  it('runs a gate with a quoted interpreter through the real shell', async () => {
    const line = withPython('python3 -e "process.stdout.write(String(1 + 1))" -- a "b c"', process.execPath);
    const out = await shell(line, { cwd: ROOT });
    assert.equal(out.code, 0, out.stderr);
    assert.equal(out.stdout, '2');
    const failing = await shell(withPython('python3 -e "process.exit(3)"', process.execPath), { cwd: ROOT });
    assert.equal(failing.code, 3, 'the gate\'s own exit code comes back');
  });

  it('refuses to start on a finished task, from a checkout behind origin/main, or over a leftover worktree', () => {
    const backlog = 'tasks:\n  - id: T0-001\n    status: planned\n  - id: T0-002\n    status: done\n  - id: T0-003\n    status: retired\n';
    assert.equal(taskFromBacklog(parse(backlog).tasks, 'T0-001').status, 'planned');
    assert.throws(() => taskFromBacklog(parse(backlog).tasks, 'T0-999'), /no task T0-999/);
    const finalStep = [{ step: 'final', stage: 'verify', outcome: 'stopped', reason: 'x' }];
    const record = (resume, steps = resume ? [] : finalStep) => JSON.stringify({ runId: 'old', task: 'T0-001', steps, ...(resume ? { resume } : {}) });
    const atMerge = record({ stage: 'merge', gate: 'founder_merge', step: 7, returns: 0 });
    const atPlan = record({ stage: 'plan', gate: 'founder_plan', step: 0, returns: 0 });
    const start = (id, extra = {}) => runStart({ task: taskFromBacklog(parse(backlog).tasks, id), checkoutCurrent: true, worktreeExists: false, worktreeDir: 'wt', branch: 'feat/t0-001-x', ...extra });

    assert.deepEqual(start('T0-001'), { problems: [], resuming: false, archivePrior: false });
    for (const id of ['T0-002', 'T0-003']) {
      assert.match(start(id).problems.join(), /nothing to run/, id);
      assert.match(start(id, { priorRecord: atPlan, worktreeExists: true }).problems.join(), /nothing to run/, `${id} waiting at founder_plan`);
      assert.deepEqual(start(id, { priorRecord: atMerge, worktreeExists: true }), { problems: [], resuming: true, archivePrior: false }, `${id} resumes from founder_merge`);
    }
    assert.match(start('T0-001', { checkoutCurrent: false, priorRecord: atMerge }).problems.join(), /does not contain origin\/main/);

    assert.deepEqual(start('T0-001', { priorRecord: atPlan, worktreeExists: true }), { problems: [], resuming: true, archivePrior: false });
    assert.deepEqual(start('T0-001', { priorRecord: record(), worktreeExists: false }), { problems: [], resuming: false, archivePrior: true });
    assert.match(start('T0-001', { priorRecord: record(), worktreeExists: true }).problems.join(), /earlier run of T0-001 is still at wt.*git branch -D feat\/t0-001-x/);
    assert.deepEqual(start('T0-001', { priorRecord: record(undefined, [{ step: 'end', stage: 'end' }].map((s) => ({ ...s, step: 9 }))), worktreeExists: false }).archivePrior, true, 'a run that reached end is finished');
    const interrupted = record(undefined, [{ step: 3, stage: 'implement', outcome: 'pass' }]);
    assert.deepEqual(start('T0-001', { priorRecord: interrupted, worktreeExists: true }), { problems: [], resuming: true, archivePrior: false });
    assert.match(start('T0-002', { priorRecord: interrupted, worktreeExists: true }).problems.join(), /nothing to run/, 'but never on a done task');
    assert.match(start('T0-001', { worktreeExists: true }).problems.join(), /earlier run of T0-001/);
  });

  describe('a run that stopped goes on when the founder says so (FD-001 item 5; run T0-030)', () => {
    const FIXED = 'c'.repeat(40);
    const { stages, loopLimit } = blueprint;
    const review = { step: 15, stage: 'review', outcome: 'fail', verdict: 'CHANGES REQUESTED', log: 'a negative gift card passes' };
    const stoppedRun = (last = review) => ({ runId: 'r', task: 'T0-001', steps: [{ step: 12, stage: 'verify', outcome: 'pass', sha: SHA }, last, { step: 'final', stage: last.stage, outcome: 'stopped', reason: 'return 4 exceeds loopLimit 3', returns: 4, at: '2026-12-30T10:48:00.000Z' }] });
    const decided = (at = '2026-12-30T11:00:00.000Z') => [{ question: 'q', note: 'Go on.', at }];
    const worktree = (head, status = '') => ({ head: async () => head, status: async () => status });
    const goOn = (head, { last, status, answers = decided() } = {}) => goOnAfterStop({ state: stoppedRun(last), answers, stages, git: worktree(head, status) });

    it('keeps its worktree and record, and only a decision made after the stop counts', () => {
      const start = (answers) => runStart({ task: { id: 'T0-001', status: 'planned' }, checkoutCurrent: true, priorRecord: JSON.stringify(stoppedRun()), answers, worktreeExists: true, worktreeDir: 'wt', branch: 'feat/t0-001-x', unfinished: ['T0-002 (planned)'] });
      assert.deepEqual(start(decided()), { problems: [], resuming: true, archivePrior: false });
      for (const answers of [undefined, [], decided('2026-12-30T10:00:00.000Z')]) assert.match(start(answers).problems.join(), /git branch -D feat\/t0-001-x.*to go on with that run instead: pnpm factory revise T0-001 "<your decision>"/);
    });

    it('goes back to implement with the failure when the commit is the one that failed', async () => {
      assert.deepEqual(await goOn(SHA), { stage: 'implement', gate: INTERRUPTED, step: 15, returns: 0, lastFailure: review });
    });

    it('goes by the last return and the last commit, not by an earlier one', async () => {
      const state = stoppedRun();
      state.steps.unshift({ step: 4, stage: 'verify', outcome: 'pass', sha: FIXED }, { step: 5, stage: 'audit-tests', outcome: 'fail', log: 'an older gap' });
      const { stage, lastFailure } = await goOnAfterStop({ state, answers: decided(), stages, git: worktree(SHA) });
      assert.deepEqual([stage, lastFailure], ['implement', review]);
    });

    it('goes to verify, so every check runs again, when someone else committed the fix', async () => {
      assert.equal((await goOn(FIXED)).stage, 'verify');
    });

    /** The record of a run whose stage `at` ended in `error`, as the engine writes it: the stage itself has no step (FD-001 item 5). */
    const errorAt = async (at) => {
      const { ports, records } = stubPorts({ [at]: [{ outcome: 'error', reason: 'a judge changed the worktree' }] });
      await runTask({ blueprint, task: { id: 'T0-000' }, ports: { ...ports, record: async (entry) => records.push({ at: '2026-12-30T10:48:00.000Z', ...(entry.stage === 'plan' ? {} : { sha: SHA }), ...entry }) } });
      return { runId: 'r', task: 'T0-000', steps: records };
    };
    const goOnFrom = (state, head) => goOnAfterStop({ state, answers: decided(), stages, git: worktree(head) });

    for (const stage of ['verify', 'audit-tests', 'e2e', 'review', 'publish', 'merge']) {
      it(`runs ${stage} again when it broke off, and every check when the commit is no longer the one they passed`, async () => {
        const state = await errorAt(stage);
        assert.deepEqual([(await goOnFrom(state, SHA)).stage, (await goOnFrom(state, FIXED)).stage], [stage, 'verify']);
      });
    }

    it('starts plan or implement again when it broke off, whatever it had committed', async () => {
      assert.deepEqual([(await goOnFrom(await errorAt('plan'), FIXED)).stage, (await goOnFrom(await errorAt('implement'), FIXED)).stage], ['plan', 'implement']);
    });

    it("keeps implement's own commits with implement", async () => {
      assert.equal((await goOn(FIXED, { last: { step: 13, stage: 'implement', outcome: 'fail', reason: 'uncommitted changes remain' } })).stage, 'implement');
    });

    it('keeps its place when it is killed after going on, though the stop is still the last record', async () => {
      const resume = await goOn(SHA);
      assert.equal(await goOnAfterStop({ state: { ...stoppedRun(), resume }, answers: decided(), stages, git: worktree(FIXED, ' M a.ts\n') }), undefined);
    });

    it('refuses to judge a worktree with uncommitted changes', async () => {
      await assert.rejects(goOn(FIXED, { status: ' M a.ts\n' }), /uncommitted changes.*\n M a\.ts/s);
    });

    it('does nothing without a decision', async () => {
      assert.equal(await goOn(FIXED, { answers: decided('2026-12-30T10:00:00.000Z') }), undefined);
    });

    it('may use every return again, then stops again', async () => {
      const fail = { outcome: 'fail', reason: 'changes requested' };
      const { ports, calls } = stubPorts({ review: Array(loopLimit + 1).fill(fail) });
      const result = await runTask({ blueprint, task: { id: 'T0-000' }, ports, resume: await goOn(FIXED) });
      assert.deepEqual([result.status, result.returns, calls[0], calls.filter((c) => c === 'review').length], ['stopped', loopLimit + 1, 'verify', loopLimit + 1]);
    });
  });

  it('refuses to start a new run while a dependency is unfinished, but lets a waiting run resume', () => {
    const backlog = [
      'tasks:',
      '  - { id: T0-001, status: done, depends: [] }',
      '  - { id: T0-002, status: retired, depends: [] }',
      '  - { id: T0-003, status: planned, depends: [] }',
      '  - { id: T0-004, status: in_review, depends: [] }',
      '  - { id: T0-010, status: planned, depends: [T0-001, T0-002] }',
      '  - { id: T0-011, status: planned, depends: [T0-001, T0-003, T0-004, T0-999] }',
      '  - { id: T0-012, status: planned }',
    ].join('\n');
    const task = (id) => taskFromBacklog(parse(backlog).tasks, id);
    assert.deepEqual(unfinishedDependencies(parse(backlog).tasks, task('T0-010')), [], 'done and retired both count as finished');
    assert.deepEqual(unfinishedDependencies(parse(backlog).tasks, task('T0-011')), ['T0-003 (planned)', 'T0-004 (in_review)', 'T0-999 (not in the backlog)']);
    assert.deepEqual(unfinishedDependencies(parse(backlog).tasks, task('T0-012')), [], 'a task with no depends list');

    const unfinished = unfinishedDependencies(parse(backlog).tasks, task('T0-011'));
    const start = (extra) => runStart({ task: task('T0-011'), checkoutCurrent: true, worktreeExists: false, worktreeDir: 'wt', branch: 'feat/t0-011-x', unfinished, ...extra });
    assert.match(start({}).problems.join(), /T0-011 depends on unfinished tasks on origin\/main: T0-003 \(planned\), T0-004 \(in_review\), T0-999 \(not in the backlog\)/);
    const waiting = JSON.stringify({ runId: 'r', task: 'T0-011', steps: [], resume: { stage: 'plan', gate: 'founder_plan', step: 0, returns: 0 } });
    assert.deepEqual(start({ priorRecord: waiting, worktreeExists: true }), { problems: [], resuming: true, archivePrior: false }, 'a waiting run resumes');
    const finished = JSON.stringify({ runId: 'r', task: 'T0-011', steps: [{ step: 'final', stage: 'verify', outcome: 'stopped' }] });
    assert.match(start({ priorRecord: finished }).problems.join(), /depends on unfinished/, 'a finished earlier run does not bypass it');
  });

  it('lets only a run that reached merge or handoff resume after its task is done or retired', () => {
    const record = (resume) => JSON.stringify({ runId: 'r', task: 'T0-001', steps: [], ...(resume ? { resume } : {}) });
    for (const gate of ['founder_merge', STOPPED, INTERRUPTED, 'machine problem: main could not be fetched from GitHub: offline', 'factory-merge could not be dispatched: offline', undefined])
      assert.equal(resumesAfterDone(record({ stage: 'merge', gate, step: 7, returns: 0 })), true, `${gate}: merge passes or waits, and starts nothing`);
    assert.equal(resumesAfterDone(record({ stage: 'plan', gate: 'founder_plan', step: 0, returns: 0 })), false, 'waiting at founder_plan');
    assert.equal(resumesAfterDone(record({ stage: 'handoff', gate: STOPPED, step: 8, returns: 0 })), true, 'merged; only the handoff is left');
    assert.equal(resumesAfterDone(record({ stage: 'verify', gate: STOPPED, step: 3, returns: 0 })), false, 'nothing of this run was merged');
    assert.equal(resumesAfterDone(record()), false, 'a finished record');
    assert.equal(resumesAfterDone(undefined), false, 'no record');
    assert.equal(resumesAfterDone('{not json'), false, 'an unreadable record');
  });

  it("uses the branch a worktree is really on, not one rebuilt from a renamed task's title", () => {
    assert.equal(worktreeBranch({ code: 0, stdout: 'feat/t0-001-old-title\n' }, 'wt', 'T0-001'), 'feat/t0-001-old-title');
    assert.throws(() => worktreeBranch({ code: 0, stdout: 'HEAD\n' }, 'wt', 'T0-001'), /not on a branch/, 'detached');
    assert.throws(() => worktreeBranch({ code: 128, stdout: '', stderr: 'fatal' }, 'wt', 'T0-001'), /not on a branch/, 'unreadable');
    for (const other of ['main', 'feat/t0-0010-x', 'feat/t0-002-x', 'fix/t0-001-x']) assert.throws(() => worktreeBranch({ code: 0, stdout: `${other}\n` }, 'wt', 'T0-001'), /not a branch of T0-001/, other);
  });

  it("finds the real executable behind npm's Windows shims", () => {
    assert.deepEqual(shimTarget('"%dp0%\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe"   %*', 'C:/npm'), [path.join('C:/npm', 'node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe')]);
    assert.equal(shimTarget('"%dp0%\\node_modules\\@openai\\codex\\bin\\codex.js" %*', 'C:/npm')[0], process.execPath);
    assert.equal(shimTarget('echo nothing', 'C:/npm'), null);
  });

  it("skips the node.exe test in npm's shim for a JavaScript program (codex)", () => {
    const codexShim = [
      '@ECHO off',
      'SET dp0=%~dp0',
      'IF EXIST "%dp0%\\node.exe" (',
      '  SET "_prog=%dp0%\\node.exe"',
      ') ELSE (',
      '  SET "_prog=node"',
      ')',
      'endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\@openai\\codex\\bin\\codex.js" %*',
    ].join('\r\n');
    assert.deepEqual(shimTarget(codexShim, 'C:/npm'), [process.execPath, path.join('C:/npm', 'node_modules\\@openai\\codex\\bin\\codex.js')]);
    assert.equal(shimTarget('IF EXIST "%dp0%\\node.exe" ( SET "_prog=%dp0%\\node.exe" )', 'C:/npm'), null);
  });
});

describe('agent stages', () => {
  const harnesses = factory['x-local'].harnesses;
  const builderType = workers.implementer.harness.type;
  const register = readRules(ROOT);
  const stageText = new Proxy({}, { get: (_, stage) => `stage text for ${String(stage)}` });
  const task = { id: 'T0-001', title: 'a task' };
  const PLAN = `---\ntask: T0-001\ncommit: ${SHA}\ntitle: 'docs(repo): x'\ncriteria:\n  - id: AC-1\n    text: t\n    source: s\n    proof: p\n    failsWhen: f\nfiles: [a.md]\n---\nprose\n`;

  const models = { tiers: factory['x-local'].models, stages: Object.fromEntries(Object.entries(factory.blueprint.stages).flatMap(([n, s]) => (s['x-local']?.model ? [[n, s['x-local'].model]] : []))) };
  function world(answer, { app = true, suite = true, repo, files = {}, sensitive = ['payments'], changed = ['x'], reviewerOn, swap, builderSession, check, innerChecks, panels, dependencies = [] } = {}) {
    const w = { head: SHA, status: '', digest: '', launches: [], files: { ...files }, swaps: [] };
    const stage = makeAgentStage({
      task,
      workers: reviewerOn ? { ...workers, reviewer: { ...workers.reviewer, harness: { type: reviewerOn } } } : workers,
      models,
      stageText,
      scorers,
      harnesses,
      builderType,
      register,
      builderSession,
      innerChecks,
      panels,
      ports: {
        ...(check ? { check: async (c) => ((w.checks = [...(w.checks ?? []), w.head]), check(c, w)) } : {}),
        git: { head: async () => w.head, status: async () => (w.onGit?.('status'), w.status), digest: async () => (w.onGit?.('digest'), w.digest), diff: async () => (w.onGit?.('diff'), 'diff --git a/x b/x\n+changed'), changedFiles: async () => (w.onGit?.('changedFiles'), changed) },
        launch: async (call) => {
          w.launches.push(call);
          return { usage: { costUsd: 0.5, turns: 3 }, code: 0, stderr: '', ...(await answer(call, w)) };
        },
        records: { read: (name) => w.files[name], save: (name, text) => (w.files[name] = text) },
        hasApp: () => app,
        hasSuite: () => suite,
        ...(repo ? appPorts(repo) : {}),
        sensitiveModules: async () => sensitive,
        dependencyUpdates: async () => dependencies,
        steps: () => w.steps,
        now: () => '2026-12-17T00:00:00Z',
        instructions: { useMain: () => (w.onSwap?.('main'), w.swaps.push('main'), swap), restore: () => (w.onSwap?.('branch'), w.swaps.push('branch')) },
        // what tools/check_commit.py says of a plan title: nothing, unless a test sets w.titleProblems (T0-152)
        checkTitle: async (title) => ((w.titles = [...(w.titles ?? []), title]), w.titleProblems ?? []),
      },
    });
    return Object.assign(w, stage);
  }
  const ctx = (extra = {}) => ({ task, history: [], returns: 0, ...extra });
  const approve = (sha = SHA) => `looks right\n\nVERDICT: APPROVE ${sha}`;
  const prompts = (w, stage) => w.launches.filter((l) => l.stage === stage).map((l) => l.prompt);
  const scores = (w) => JSON.parse(w.files['scores.json'] ?? '[]');

  const gitFailsAfterLaunch = (w) => {
    w.onGit = (read) => {
      if (w.launches.length && ['diff', 'changedFiles'].includes(read)) throw new MachineProblem('git could not read the change');
    };
    return w;
  };
  const statusFails = (w, when) => {
    w.onGit = (read) => {
      if (read === 'status' && when(w)) throw new MachineProblem('git could not read the uncommitted changes');
    };
    return w;
  };

  it('a judge whose worktree git cannot read afterwards pauses the run, with its cost, and never passes as clean', async () => {
    const w = statusFails(world(() => ({ text: approve() })), (x) => x.launches.length > 0);
    const result = await w.agent('review', 'reviewer', ctx());
    assert.deepEqual([result.outcome, result.usage?.costUsd, w.verdicts.review], ['waiting', 0.5, undefined]);
    assert.match(result.reason, /^machine problem: git could not read the uncommitted changes.*whether review changed the worktree is not known/s);
    assert.equal(w.swaps.at(-1), 'branch', "the branch's skills are put back");
    const early = statusFails(world(() => ({ text: approve() })), () => true);
    await assert.rejects(early.agent('review', 'reviewer', ctx()), MachineProblem);
    assert.equal(early.launches.length, 0, 'no agent starts on a worktree git cannot read');
  });

  it('a worktree that is gone is still named as gone when git cannot read its status either', async () => {
    const w = statusFails(world((_call, state) => ((state.head = ''), { text: approve() })), (x) => x.head === '');
    assert.match((await w.agent('review', 'reviewer', ctx())).reason, /^machine problem: the worktree is missing/);
  });

  it('an implementer whose uncommitted changes git cannot read pauses the run instead of finishing', async () => {
    const files = { 'founder-answers.json': JSON.stringify([{ question: 'q', note: 'n', at: '2026-12-17T10:00:00.000Z' }]) };
    const w = statusFails(world((_call, state) => ((state.head = OTHER), { text: 'done' }), { files }), (x) => x.launches.length === 1);
    const first = await w.agent('implement', 'implementer', ctx());
    assert.deepEqual([first.outcome, first.startSha, first.usage?.costUsd], ['waiting', SHA, 0.5]);
    assert.match(first.reason, /^machine problem: git could not read the uncommitted changes/);
    const again = await w.agent('implement', 'implementer', ctx({ startSha: first.startSha }));
    assert.deepEqual([again.outcome, again.sha], ['pass', OTHER], 'the commit made before the pause counts');
  });

  it('a fix inside implement that git cannot check pauses with the cost of both agents', async () => {
    const check = async () => ({ outcome: 'fail', reason: 'gates failed: G-901', log: '' });
    const w = statusFails(world((_call, state) => ((state.head = OTHER), { text: 'done' }), { innerChecks: 1, check }), (x) => x.launches.length === 2);
    const result = await w.agent('implement', 'implementer', ctx());
    assert.deepEqual([result.outcome, result.startSha, result.usage?.costUsd, result.innerFixes], ['waiting', OTHER, 1, ['gates failed: G-901']]);
  });

  const swapFails = (w, which) => {
    w.onSwap = (to) => {
      if (to === which) throw new Error("cannot put the branch's instructions back");
    };
    return w;
  };

  it("a judge after which git cannot put the branch's skills back pauses the run, with its cost", async () => {
    const answer = (call) => ({ text: call.stage === SCORE ? 'LABEL: rigorous' : approve() });
    const w = swapFails(world(answer), 'branch');
    const result = await w.agent('review', 'reviewer', ctx());
    assert.deepEqual([result.outcome, result.harness, result.usage?.costUsd], ['waiting', 'claude-code', 0.5]);
    assert.match(result.reason, /^machine problem: cannot put the branch's instructions back/);
    const unread = swapFails(statusFails(world(answer), (x) => x.launches.length > 0), 'branch');
    assert.match((await unread.agent('review', 'reviewer', ctx())).reason, /git could not read the uncommitted changes/, 'the first problem is the one reported');
    const early = swapFails(statusFails(world(answer), () => true), 'branch');
    await assert.rejects(early.agent('review', 'reviewer', ctx()), MachineProblem);
    const before = swapFails(world(answer), 'main');
    assert.deepEqual([(await before.agent('review', 'reviewer', ctx())).outcome, before.launches.length], ['waiting', 0], 'a swap left by a killed run that git cannot undo');
  });

  it("a grade after which git cannot put the branch's skills back is recorded once, and the run ends", async () => {
    const w = swapFails(world(() => ({ text: 'LABEL: rigorous' })), 'branch');
    const entry = await w.grade('review-quality', { 'The review': 'r' });
    assert.deepEqual([entry.label, scores(w).length], ['rigorous', 1]);
    assert.match(scores(w)[0].error, /cannot put the branch's instructions back/);
  });

  it('git failing around a grader never crashes the run: it is recorded, and a stage pauses when the grader ran', async () => {
    const unread = statusFails(world(() => ({ text: 'LABEL: rigorous' })), () => true);
    assert.match((await unread.grade('review-quality', { 'The review': 'r' })).error, /git could not read the uncommitted changes/);
    assert.equal(unread.launches.length, 0, 'no grader starts on a worktree git cannot read');
    assert.equal(scores(unread).length, 1);
    const graded = (x) => x.launches.some((l) => l.stage === SCORE);
    const w = statusFails(world((call) => ({ text: call.stage === SCORE ? 'LABEL: rigorous' : approve() })), graded);
    const result = await w.agent('review', 'reviewer', ctx());
    assert.deepEqual([result.outcome, result.usage?.costUsd], ['waiting', 0.5]);
    assert.match(result.reason, /^machine problem: the review-quality grader after review: .*whether the grader changed the worktree is not known/s);
    assert.equal(scores(w).length, 1);
    let reads = 0;
    const skipped = statusFails(world((call) => ({ text: call.stage === SCORE ? 'LABEL: rigorous' : approve() })), () => (reads += 1) === 3);
    assert.equal((await skipped.agent('review', 'reviewer', ctx())).verdict, 'APPROVE', 'a grader that never started costs no verdict');
  });

  it('a judging stage reads git before it starts an agent, so a later git failure loses no verdict', async () => {
    const asked = `weak\n\nVERDICT: CHANGES REQUESTED ${SHA}`;
    for (const panels of [{}, { review: [{ harness: 'claude-code', model: 'final' }, { harness: 'codex', model: 'gpt-6.3-astra' }] }]) {
      const w = gitFailsAfterLaunch(world((call) => ({ text: call.stage === 'review' ? asked : 'LABEL: rigorous' }), { panels }));
      const result = await w.agent('review', 'reviewer', ctx());
      assert.deepEqual([result.outcome, result.verdict], ['fail', 'CHANGES REQUESTED']);
    }
    const w = gitFailsAfterLaunch(world((call) => (call.type === 'codex' ? { code: 1, stderr: "ERROR: You've hit your usage limit" } : { text: call.stage === 'review' ? approve() : 'LABEL: rigorous' }), { reviewerOn: 'codex' }));
    assert.equal((await w.agent('review', 'reviewer', ctx())).verdict, 'APPROVE', 'the fallback reviewer');
  });

  it('a panel starts no reviewer when git cannot say which model one of them needs', async () => {
    let reads = 0;
    const w = world(() => ({ text: approve() }), {
      panels: { review: [{ harness: 'codex', model: 'gpt-6.3-astra' }, { harness: 'claude-code', model: 'final' }] },
    });
    w.onGit = (read) => {
      if (read === 'changedFiles' && (reads += 1) > 1) throw new MachineProblem('git could not read the change');
    };
    await assert.rejects(w.agent('review', 'reviewer', ctx()), MachineProblem);
    assert.equal(w.launches.length, 0);
  });

  it('an inner check that git kept from finishing leaves the commit to verify', async () => {
    const check = async () => {
      throw new MachineProblem('git could not read the change');
    };
    const files = { 'founder-answers.json': JSON.stringify([{ question: 'q', note: 'n', at: '2026-12-17T10:00:00.000Z' }]) };
    const w = world(() => ({ text: 'nothing to change' }), { innerChecks: 1, check, files });
    const result = await w.agent('implement', 'implementer', ctx());
    assert.deepEqual([result.outcome, result.sha, result.checked], ['pass', SHA, undefined]);
    const broken = world((_call, state) => ((state.head = OTHER), { text: 'done' }), { innerChecks: 1, check: async () => { throw new TypeError('a bug'); } });
    await assert.rejects(broken.agent('implement', 'implementer', ctx()), TypeError);
  });

  // T0-151: the builder keeps one Claude Code session; a return sees what the attempt it fixes did
  const session = (id) => ({ usage: { costUsd: 0.5, turns: 3, sessionId: id } });
  it('the builder keeps one Claude Code session across plan, its revision, implement and returns; judges and graders never resume', async () => {
    let n = 0;
    const w = world((call, state) => {
      if (call.stage === 'plan') return { ...session('S1'), text: (n += 1) === 1 ? 'no front matter' : PLAN };
      if (call.stage === 'implement') return (state.head = state.head === SHA ? OTHER : SHA), { ...session('S1'), text: 'done' };
      if (call.stage === 'audit-tests') return { ...session('J1'), text: `ok\n\nVERDICT: PASS ${state.head}` };
      return { ...session(`G${n}`), text: 'LABEL: testable' };
    }, { builderSession: 'resume' });
    const first = await w.agent('plan', 'planner', ctx());
    assert.equal(first.outcome, 'revise');
    assert.equal(w.launches[0].resume, undefined, 'the first builder launch starts the session');
    assert.deepEqual(first.session, { id: 'S1', resumed: false });
    assert.equal(JSON.parse(w.files['builder-session.json']).sessionId, 'S1');
    const plan = await w.agent('plan', 'planner', ctx({ lastFailure: { stage: 'plan', reason: first.reason } }));
    assert.deepEqual([plan.outcome, plan.session], ['pass', { id: 'S1', resumed: true }], 'a plan revision resumes it');
    const built = await w.agent('implement', 'implementer', ctx());
    assert.deepEqual([built.outcome, built.session], ['pass', { id: 'S1', resumed: true }]);
    await w.agent('audit-tests', 'test-auditor', ctx());
    const back = await w.agent('implement', 'implementer', ctx({ history: [{ stage: 'implement' }], lastFailure: { stage: 'audit-tests', reason: 'weak test' } }));
    assert.equal(back.session.resumed, true, 'a return resumes the same session');
    const builders = w.launches.filter((l) => ['plan', 'implement'].includes(l.stage));
    assert.deepEqual(builders.map((l) => l.resume), [undefined, 'S1', 'S1', 'S1']);
    const others = w.launches.filter((l) => !['plan', 'implement'].includes(l.stage));
    assert.ok(others.length >= 2, 'the judge and the plan grader ran');
    for (const l of others) assert.equal(l.resume, undefined, `${l.stage} never resumes`);
    for (const l of others) assert.ok(!l.prompt.includes('S1'), `${l.stage} is never given the builder's session`);
    assert.equal(JSON.parse(w.files['builder-session.json']).sessionId, 'S1', "a judge's session never replaces the builder's");
  });

  it('a resume that ran no session is launched once more without it, and that session is kept', async () => {
    const w = world((call) => (call.resume ? { code: 1, usage: undefined, stderr: 'No conversation found with session ID: S1' } : { ...session('S2'), text: PLAN }), { builderSession: 'resume', files: { 'builder-session.json': JSON.stringify({ sessionId: 'S1' }) } });
    const result = await w.agent('plan', 'planner', ctx());
    assert.equal(result.outcome, 'pass');
    assert.deepEqual(w.launches.filter((l) => l.stage === 'plan').map((l) => l.resume), ['S1', undefined]);
    assert.deepEqual(result.session, { id: 'S2', resumed: false, resumeFailed: true });
    assert.equal(JSON.parse(w.files['builder-session.json']).sessionId, 'S2');
    assert.match(w.files['plan-resume.log'], /No conversation found/);
    const capped = world(() => ({ code: 1, ...session('S1'), stderr: 'error_max_turns' }), { builderSession: 'resume', files: { 'builder-session.json': JSON.stringify({ sessionId: 'S1' }) } });
    assert.equal((await capped.agent('implement', 'implementer', ctx())).outcome, 'waiting');
    assert.equal(capped.launches.length, 1);
  });

  it('with builderSession fresh or unset, or on a harness other than Claude Code, nothing is resumed', async () => {
    for (const builderSession of ['fresh', undefined]) {
      const w = world(() => ({ ...session('S1'), text: PLAN }), { builderSession });
      await w.agent('plan', 'planner', ctx());
      await w.agent('plan', 'planner', ctx());
      assert.deepEqual(w.launches.filter((l) => l.stage === 'plan').map((l) => l.resume), [undefined, undefined], String(builderSession));
      assert.equal(w.files['builder-session.json'], undefined);
    }
    const codex = makeAgentStage({ task, workers: { ...workers, planner: { ...workers.planner, harness: { type: 'codex' } } }, models, stageText, scorers, harnesses, builderType, register, builderSession: 'resume', ports: { git: { head: async () => SHA, status: async () => '', digest: async () => '', diff: async () => '', changedFiles: async () => [] }, launch: async (call) => (calls.push(call), { code: 0, stderr: '', text: PLAN, usage: undefined }), records: { read: (n) => files[n], save: (n, t) => (files[n] = t) }, hasApp: () => true, sensitiveModules: async () => [], recorded: () => undefined, now: () => 'now', instructions: { useMain: () => undefined, restore: () => {} } } });
    const calls = [];
    const files = { 'builder-session.json': JSON.stringify({ sessionId: 'S1' }) };
    await codex.agent('plan', 'planner', ctx());
    assert.equal(calls.find((c) => c.stage === 'plan').resume, undefined, 'codex is never resumed');
  });

  it('with no app the runtime records NO-APP itself and launches no agent', async () => {
    const w = world(() => ({ text: 'VERDICT: PASS x' }), { app: false });
    const result = await w.agent('e2e', 'e2e-explorer', ctx());
    assert.deepEqual([result.outcome, result.verdict, w.launches.length], ['pass', 'NO-APP', 0]);
    assert.match(w.files['e2e.md'], new RegExp(`VERDICT: NO-APP ${SHA}\\n$`));
    assert.equal(w.verdicts.e2e, 'NO-APP');
    const withApp = world(() => ({ text: `drove it\n\nVERDICT: PASS ${SHA}` }));
    assert.equal((await withApp.agent('e2e', 'e2e-explorer', ctx())).verdict, 'PASS');
    assert.equal(withApp.launches.length, 1);
  });

  it('with an app but no e2e suite the runtime records NO-SUITE itself and launches no agent (T0-118)', async () => {
    const w = world(() => ({ text: `drove it\n\nVERDICT: PASS ${SHA}` }), { suite: false });
    const result = await w.agent('e2e', 'e2e-explorer', ctx());
    assert.deepEqual([result.outcome, result.verdict, w.launches.length], ['pass', 'NO-SUITE', 0]);
    assert.match(w.files['e2e.md'], new RegExp(`VERDICT: NO-SUITE ${SHA}\\n$`));
    assert.equal(w.verdicts.e2e, 'NO-SUITE');
  });

  it('a repository with apps/storefront goes from NO-SUITE to the e2e agent when its first journey lands (T0-118)', async () => {
    const repo = mkdtempSync(path.join(os.tmpdir(), 'factory-storefront-'));
    const e2e = async () => {
      const w = world(() => ({ text: `drove it\n\nVERDICT: PASS ${SHA}` }), { repo });
      return [(await w.agent('e2e', 'e2e-explorer', ctx())).verdict, w.launches.length];
    };
    try {
      assert.deepEqual(await e2e(), ['NO-APP', 0]);
      mkdirSync(path.join(repo, 'apps', 'storefront'), { recursive: true });
      writeFileSync(path.join(repo, 'apps', 'storefront', 'package.json'), '{}');
      assert.deepEqual(await e2e(), ['NO-SUITE', 0]);
      mkdirSync(path.join(repo, 'tests', 'e2e', 'journeys'), { recursive: true });
      writeFileSync(path.join(repo, 'tests', 'e2e', 'journeys', 'browse.spec.ts'), '');
      assert.deepEqual(await e2e(), ['PASS', 1]);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
    assert.match(readFileSync(path.join(ROOT, 'tools/factory/run.mjs'), 'utf8'), /^\s*\.\.\.appPorts\(\s*cwd\s*\)/m, 'the run reads its own worktree');
  });

  it('with neither an app nor a suite the verdict stays NO-APP', async () => {
    const w = world(() => ({ text: 'VERDICT: PASS x' }), { app: false, suite: false });
    assert.equal((await w.agent('e2e', 'e2e-explorer', ctx())).verdict, 'NO-APP');
  });

  it('a judge that edits files has its approval refused and stops the run', async () => {
    const w = world((call, state) => {
      state.status = ' M modules/orders/a.ts\n';
      return { text: approve() };
    });
    const result = await w.agent('review', 'reviewer', ctx());
    assert.equal(result.outcome, 'error');
    assert.match(result.reason, /review: the stage changed files in the worktree:\n M modules\/orders\/a\.ts/);
    const committed = world((call, state) => ((state.head = OTHER), { text: approve() }));
    assert.match((await committed.agent('audit-tests', 'test-auditor', ctx())).reason, /head moved/);
  });

  it('a judge that edits files and then crashes or ends without a readable answer is still caught', async () => {
    const crashed = world((call, state) => ((state.status = '?? notes.md\n'), { code: 1, stderr: 'budget exceeded' }));
    assert.equal((await crashed.agent('review', 'reviewer', ctx())).outcome, 'error');
    const unreadable = world((call, state) => ((state.status = '?? notes.md\n'), { error: 'no final message' }));
    assert.equal((await unreadable.agent('review', 'reviewer', ctx())).outcome, 'error');
    const planner = world((call, state) => ((state.status = ' M docs/x.md\n'), { text: PLAN }));
    assert.equal((await planner.agent('plan', 'planner', ctx())).outcome, 'error');
  });

  it('a file left untracked before the judge started is not the judge\'s change', async () => {
    const w = world(() => ({ text: approve() }));
    w.status = '?? .cache/left-by-verify\n';
    assert.equal((await w.agent('review', 'reviewer', ctx())).outcome, 'pass');
  });

  it('a failed judgement carries its findings to the implementer, who sees why the run came back', async () => {
    const findings = 'Blocker: a refund can exceed its payment (modules/refunds/refund.ts:12).';
    const w = world((call) => (call.stage === 'review' ? { text: `${findings}\n\nVERDICT: CHANGES REQUESTED ${SHA}` } : { text: 'fixed' }));
    const failed = await w.agent('review', 'reviewer', ctx());
    assert.equal(failed.outcome, 'fail');
    assert.match(failed.log, /a refund can exceed its payment/);
    const back = world((call, state) => ((state.head = OTHER), { text: 'fixed' }));
    await back.agent('implement', 'implementer', ctx({ lastFailure: { stage: 'review', ...failed }, history: [{ stage: 'implement' }] }));
    assert.match(prompts(back, 'implement')[0], /## Why the run came back\n\nreview: [^\n]*\n\n[\s\S]*a refund can exceed its payment/);
  });

  it('the builder and the planner see the run so far; the judges do not, and only reviews get the checklist', async () => {
    const files = { 'progress.md': '- attempt 1: verify failed G-008', 'plan.md': PLAN };
    const w = world((call, state) => (call.stage === 'implement' ? ((state.head = OTHER), { text: 'done' }) : { text: call.stage === 'plan' ? PLAN : approve() }), { files });
    await w.agent('plan', 'planner', ctx());
    await w.agent('implement', 'implementer', ctx());
    w.head = SHA;
    await w.agent('audit-tests', 'test-auditor', ctx());
    await w.agent('review', 'reviewer', ctx());
    for (const stage of ['plan', 'implement']) assert.match(prompts(w, stage)[0], /## The run so far\n\n- attempt 1/);
    for (const stage of ['audit-tests', 'review']) {
      assert.doesNotMatch(prompts(w, stage)[0], /The run so far|attempt 1/);
      assert.match(prompts(w, stage)[0], /## The diff against main\n\ndiff --git/);
    }
    assert.match(prompts(w, 'review')[0], /## Review checklist\n\nThe questions[\s\S]*- R-[A-Z]+-\d+ /);
    assert.doesNotMatch(prompts(w, 'audit-tests')[0], /Review checklist/);
  });

  it('only the implementer gets the git identity, and every stage reports what it cost', async () => {
    const w = world((call, state) => (call.stage === 'implement' ? ((state.head = OTHER), { text: 'done' }) : { text: approve(state.head) }));
    const built = await w.agent('implement', 'implementer', ctx());
    const judged = await w.agent('audit-tests', 'test-auditor', ctx());
    assert.deepEqual(w.launches.map((l) => [l.stage, l.withIdentity]), [['implement', true], ['audit-tests', false]]);
    assert.deepEqual([built.usage.costUsd, judged.usage.costUsd], [0.5, 0.5]);
    const crashed = world(() => ({ code: 1, stderr: 'budget exceeded' }));
    const failed = await crashed.agent('audit-tests', 'test-auditor', ctx());
    assert.deepEqual([failed.outcome, failed.usage.costUsd], ['waiting', 0.5]);
    assert.match(crashed.files['audit-tests.log'], /budget exceeded/);
  });

  // T0-152: run T0-070 2e436a34 failed CI on a plan title of 90 characters, which the implementer cannot change
  it("a plan whose title the commit checker refuses goes back to the planner with the checker's errors, ungraded", async () => {
    const w = Object.assign(world(() => ({ text: PLAN })), { titleProblems: ['subject is 90 characters; the limit is 72'] });
    const result = await w.agent('plan', 'planner', ctx());
    assert.equal(result.outcome, 'revise');
    assert.match(result.reason, /the plan's title, which becomes the pull request title, does not pass tools\/check_commit\.py: subject is 90 characters; the limit is 72/);
    assert.deepEqual(w.titles, ['docs(repo): x']);
    assert.equal(w.launches.filter((l) => l.stage === SCORE).length, 0, 'a plan sent back is not graded');
    const ok = world(() => ({ text: PLAN }));
    assert.equal((await ok.agent('plan', 'planner', ctx())).outcome, 'pass');
  });

  it('implement must leave a new, clean commit, and a return must commit its fix', async () => {
    // FD-003: an attempt that commits nothing waits for the founder; runs T0-125 and T0-133 stopped here
    const none = world(() => ({ text: 'nothing to do' }));
    const first = await none.agent('implement', 'implementer', ctx());
    assert.deepEqual([first.outcome, first.startSha], ['waiting', SHA]);
    assert.match(first.reason, /^founder_answer: implement made no commit\. Its final message \(implement\.md\) says why/);
    const back = await none.agent('implement', 'implementer', ctx({ history: [{ stage: 'implement' }], lastFailure: { stage: 'verify', reason: 'gates failed: G-062' } }));
    assert.match(back.reason, /^founder_answer: implement made no new commit on a return\. The run came back from verify: gates failed: G-062\./);
    const dirty = world((call, state) => ((state.head = OTHER), (state.status = ' M a.ts\n'), { text: 'done' }));
    assert.match((await dirty.agent('implement', 'implementer', ctx())).reason, /uncommitted changes remain:\n M a\.ts/);
    const clean = world((call, state) => ((state.head = OTHER), { text: 'done' }));
    assert.deepEqual(await clean.agent('implement', 'implementer', ctx()).then((r) => [r.outcome, r.sha]), ['pass', OTHER]);
  });

  it('an implementer that asks the founder pauses, and the answer reaches the implementer and the judges', async () => {
    assert.equal(founderQuestion('I checked it.\n\nNEEDS FOUNDER: the finding is wrong, AC-2 says so\n'), 'the finding is wrong, AC-2 says so');
    for (const text of ['NEEDS FOUNDER: x\nbut I fixed it', 'NEEDS FOUNDER:', 'done']) assert.equal(founderQuestion(text), undefined, text);

    const w = world((call, state) => {
      if (call.stage !== 'implement') return { text: approve(state.head) };
      return w.files['founder-answers.json'] ? { text: 'nothing left to change' } : { text: 'NEEDS FOUNDER: BUILDER REASONING' };
    });
    const onReturn = () => ctx({ history: [{ stage: 'implement' }] });
    const asked = await w.agent('implement', 'implementer', onReturn());
    assert.deepEqual([asked.outcome, asked.reason, asked.startSha], ['waiting', 'founder_answer: BUILDER REASONING', SHA]);

    w.files['founder-answers.json'] = JSON.stringify([{ question: 'BUILDER REASONING', note: 'Leave the limit at 5.', at: '2026-12-17T10:00:00.000Z' }]);
    const settled = await w.agent('implement', 'implementer', onReturn());
    assert.deepEqual([settled.outcome, settled.sha], ['pass', SHA], 'the founder settled it, so no new commit is needed');
    assert.match(prompts(w, 'implement')[1], /You asked: BUILDER REASONING\n {2}The founder: Leave the limit at 5\./);
    await w.agent('review', 'reviewer', ctx());
    assert.match(prompts(w, 'review')[0], /## The founder's decisions on this change\n\n- Leave the limit at 5\./);
    assert.ok(!prompts(w, 'review')[0].includes('BUILDER REASONING'), "a judge is not given the builder's reasoning");
    w.steps = [{ step: 2, stage: 'implement', outcome: 'pass', at: '2026-12-17T10:30:00.000Z' }];
    assert.match((await w.agent('implement', 'implementer', onReturn())).reason, /^founder_answer: implement made no new commit on a return/);
  });

  it("the planner of a run that went on at plan reads the founder's decision (FD-001 item 5)", async () => {
    const files = { 'founder-answers.json': JSON.stringify([{ question: 'the run stopped at plan', note: 'Split off the worker.', at: '2026-12-17T10:00:00.000Z' }]) };
    const w = world(() => ({ text: PLAN }), { files });
    await w.agent('plan', 'planner', ctx());
    assert.match(prompts(w, 'plan')[0], /The founder: Split off the worker\./);
  });

  it('a later test audit reads every earlier one that gave a verdict, and no other stage does (FD-016)', async () => {
    const said = [`GAP ONE\n\nVERDICT: FAIL ${SHA}`, 'I ran out of time', `GAP TWO\n\nVERDICT: FAIL ${SHA}`, `all good\n\nVERDICT: PASS ${SHA}`];
    const w = world((call, state) => ({ text: call.stage === 'audit-tests' ? said[prompts(state, 'audit-tests').length - 1] : approve() }));
    for (const outcome of ['fail', 'waiting', 'fail', 'pass']) {
      const result = await w.agent('audit-tests', 'test-auditor', ctx());
      assert.equal(result.outcome, outcome);
      w.steps = [...(w.steps ?? []), { stage: 'audit-tests', ...result }];
    }
    const [first, second, third, fourth] = prompts(w, 'audit-tests');
    assert.doesNotMatch(first, /Earlier test audits/);
    assert.match(second, /## Earlier test audits of this change\n\nGAP ONE/);
    assert.ok(!third.includes('I ran out of time'), 'an audit without a verdict judged nothing');
    assert.match(fourth, /GAP ONE[\s\S]*VERDICT: FAIL [0-9a-f]{40}[\s\S]*GAP TWO/);
    await w.agent('review', 'reviewer', ctx());
    assert.doesNotMatch(prompts(w, 'review')[0], /GAP ONE/);
  });

  it('two auditors do the first test audit at once; both reports go back whole, and a later audit is one auditor (FD-016)', async () => {
    const AUDITORS = factory.blueprint.stages['audit-tests']['x-local'].panel;
    const long = `# Audit\n\nFIRST GAP\n${'x'.repeat(50000)}\n\nVERDICT: FAIL ${SHA}`;
    const said = { 'audit-tests-1': long, 'audit-tests-2': `# Audit\n\n## Notes\n\n- ONLY A NOTE\n\nVERDICT: PASS ${SHA}`, 'audit-tests': `fixed\n\nVERDICT: PASS ${SHA}` };
    const w = world((call) => ({ text: said[call.name] }), { panels: { 'audit-tests': AUDITORS } });
    const first = await w.agent('audit-tests', 'test-auditor', ctx());
    assert.deepEqual([first.outcome, first.verdict, w.verdicts['audit-tests'], first.usage.costUsd], ['fail', 'FAIL', 'FAIL', 1]);
    assert.deepEqual(w.launches.map((l) => [l.name, l.model, l.withIdentity]), [['audit-tests-1', 'claude-sonnet-5-6', false], ['audit-tests-2', 'claude-sonnet-5-6', false]], 'no grader scores a test audit');
    assert.equal(w.launches[0].prompt, w.launches[1].prompt);
    assert.match(first.log, /^auditor 1 \(claude-code, claude-sonnet-5-6\):\n# Audit\n\nFIRST GAP[\s\S]*auditor 2[\s\S]*ONLY A NOTE/, 'a long report keeps its first finding, and a pass its notes');
    assert.match(first.log, /\[Cut: the report has 50\d{3} characters\.\]/);
    const redone = await w.agent('audit-tests', 'test-auditor', ctx());
    assert.deepEqual([redone.verdict, w.launches.length], ['FAIL', 4], 'killed before its step was saved, the first audit is done twice again');
    assert.doesNotMatch(w.launches[3].prompt, /Earlier test audits/);
    w.steps = [{ stage: 'audit-tests', ...redone }];
    const later = await w.agent('audit-tests', 'test-auditor', ctx());
    assert.deepEqual([later.verdict, w.launches.length, w.launches[4].name], ['PASS', 5, 'audit-tests']);
    assert.equal(w.launches[4].prompt.match(/FIRST GAP/g).length, 1, 'the unsaved audit is not kept');
    assert.match(w.launches[4].prompt, /## Earlier test audits of this change[\s\S]*FIRST GAP[\s\S]*ONLY A NOTE/);

    const oneDown = world((call) => (call.name === 'audit-tests-1' ? { code: 1, stderr: 'boom' } : { text: said['audit-tests-2'] }), { panels: { 'audit-tests': AUDITORS } });
    assert.equal((await oneDown.agent('audit-tests', 'test-auditor', ctx())).verdict, 'PASS');
    assert.match(oneDown.files['audit-tests.md'], /## Not answered\n\n- auditor 1/);
    for (const ending of [`**VERDICT: FAIL ${SHA}**`, `VERDICT: FAIL ${SHA}\nDone.`, `VERDICT: FAIL ${OTHER}`, `VERDICT: FAIL ${SHA.slice(0, 7)}`]) {
      const garbled = world((call) => ({ text: call.name === 'audit-tests-1' ? `GAP\n\n${ending}` : said['audit-tests-2'] }), { panels: { 'audit-tests': AUDITORS } });
      const result = await garbled.agent('audit-tests', 'test-auditor', ctx());
      assert.deepEqual([result.outcome, garbled.verdicts['audit-tests']], ['waiting', undefined], ending);
      assert.match(result.reason, /^machine problem: audit-tests gave no verdict: auditor 1 .*\(see audit-tests-1\.md\)/);
    }
    const mixed = world((call) => ({ text: call.name === 'audit-tests-1' ? 'UNCLEAR GAP, I ran out of time' : `REAL GAP\n\nVERDICT: FAIL ${SHA}` }), { panels: { 'audit-tests': AUDITORS } });
    const sent = await mixed.agent('audit-tests', 'test-auditor', ctx());
    assert.deepEqual([sent.outcome, sent.verdict], ['fail', 'FAIL'], 'a FAIL is never put off by the other report');
    for (const kept of [sent.log, mixed.files['audit-tests.md'], mixed.files['audit-tests-earlier-1.md']]) assert.match(kept, /(?=[\s\S]*REAL GAP)[\s\S]*UNCLEAR GAP/);
    const bothDown = world(() => ({ code: 1, stderr: 'boom' }), { panels: { 'audit-tests': AUDITORS } });
    for (const attempt of [2, 4]) {
      assert.equal((await bothDown.agent('audit-tests', 'test-auditor', ctx())).outcome, 'waiting');
      assert.equal(bothDown.launches.length, attempt, 'an audit that gave no verdict is still to be done twice');
    }
  });

  const REVIEWERS = factory.blueprint.stages.review['x-local'].panel;
  const reviews = (reply, extra = {}) => world((call) => (call.stage === SCORE ? { text: 'LABEL: rigorous' } : reply(call)), { panels: { review: REVIEWERS }, ...extra });

  it('a later review stays a panel and reads every earlier review that gave a verdict (FD-017)', async () => {
    const said = { 1: `FIRST PROBLEM\n\nVERDICT: CHANGES REQUESTED ${SHA}`, 2: `CLEARED BY ANOTHER CHECK\n\nVERDICT: APPROVE ${SHA}` };
    const w = reviews((call) => ({ text: said[call.name.at(-1)] ?? `ok\n\nVERDICT: PASS ${SHA}` }));
    const first = await w.agent('review', 'reviewer', ctx());
    const redone = await w.agent('review', 'reviewer', ctx());
    w.steps = [{ stage: 'review', ...redone }];
    const second = await w.agent('review', 'reviewer', ctx());
    w.steps = [...w.steps, { stage: 'review', ...second }];
    await w.agent('review', 'reviewer', ctx());

    const asked = prompts(w, 'review');
    assert.equal(first.verdict, 'CHANGES REQUESTED');
    assert.equal(asked.length, 8, 'both reviewers judge every time');
    for (const prompt of asked.slice(0, 4)) assert.doesNotMatch(prompt, /Earlier reviews/, 'killed before its step was saved, the first review is done again as the first');
    assert.match(asked[4], /## Earlier reviews of this change\n\n[\s\S]*FIRST PROBLEM[\s\S]*CLEARED BY ANOTHER CHECK/);
    assert.equal(asked[4], asked[5]);
    assert.deepEqual([4, 6].map((i) => asked[i].match(/FIRST PROBLEM/g).length), [1, 2], 'the unsaved review is not kept');
    await w.agent('audit-tests', 'test-auditor', ctx());
    assert.doesNotMatch(prompts(w, 'audit-tests')[0], /FIRST PROBLEM/);
  });

  it('a later review done again after a stop is read once by the next one (FD-017)', async () => {
    const w = reviews(() => ({ text: `SAME PROBLEM\n\nVERDICT: CHANGES REQUESTED ${SHA}` }));
    const review = () => w.agent('review', 'reviewer', ctx());
    w.steps = [{ stage: 'review', ...(await review()) }];
    await review(); // killed before its step was saved (FD-017)
    w.steps = [...w.steps, { stage: 'review', ...(await review()) }];
    await review();

    const reports = (prompt) => prompt.split('## Earlier reviews of this change')[1].match(/## reviewer 1 /g).length;
    assert.deepEqual([2, 4, 6].map((i) => reports(prompts(w, 'review')[i])), [1, 1, 2]);
  });

  it('a change that first needed no review gets a first review when it needs one (FD-017)', async () => {
    const sensitive = [];
    const w = reviews(() => ({ text: approve() }), { sensitive });
    const none = await w.agent('review', 'reviewer', ctx());
    w.steps = [{ stage: 'review', ...none }];
    sensitive.push('payments');
    // a review that stopped before its step was saved leaves its report behind: it is not an earlier review (FD-017)
    w.files['review-earlier-1.md'] = 'STOPPED';

    const judged = await w.agent('review', 'reviewer', ctx());

    assert.deepEqual([none.verdict, judged.verdict], ['SHALLOW', 'APPROVE']);
    assert.doesNotMatch(prompts(w, 'review')[0], /Earlier reviews/);
    assert.doesNotMatch(w.files['review-earlier-1.md'], /SHALLOW|STOPPED/);
  });

  it('a commit no agent reviewed never reads as the last reviewed one (FD-017)', async () => {
    const sensitive = ['payments'];
    const w = reviews(() => ({ text: `REAL PROBLEM\n\nVERDICT: CHANGES REQUESTED ${SHA}` }), { sensitive });
    w.steps = [{ stage: 'review', ...(await w.agent('review', 'reviewer', ctx())) }];
    sensitive.pop();
    w.steps = [...w.steps, { stage: 'review', ...(await w.agent('review', 'reviewer', ctx())) }];
    sensitive.push('payments');

    await w.agent('review', 'reviewer', ctx());

    assert.equal(w.steps[1].verdict, 'SHALLOW');
    assert.match(prompts(w, 'review')[2], /## Earlier reviews of this change\n\n[\s\S]*REAL PROBLEM/);
    assert.doesNotMatch(prompts(w, 'review')[2], /VERDICT: SHALLOW [0-9a-f]/);
  });

  it('a review report without a verdict that counts is never passed over (FD-017)', async () => {
    for (const ending of [`**VERDICT: CHANGES REQUESTED ${SHA}**`, `VERDICT: CHANGES REQUESTED ${OTHER}`, 'I ran out of time']) {
      const w = reviews((call) => ({ text: call.name === 'review-2' ? `PROBLEM\n\n${ending}` : approve() }));
      const result = await w.agent('review', 'reviewer', ctx());
      assert.deepEqual([result.outcome, w.verdicts.review], ['waiting', undefined], ending);
      assert.match(result.reason, /^machine problem: review gave no verdict: reviewer 2 .*\(see review-2\.md\)/);
    }
    const mixed = reviews((call) => ({ text: call.name === 'review-2' ? 'UNCLEAR PROBLEM' : `REAL PROBLEM\n\nVERDICT: CHANGES REQUESTED ${SHA}` }));
    const sent = await mixed.agent('review', 'reviewer', ctx());
    assert.equal(sent.outcome, 'fail');
    for (const kept of [sent.log, mixed.files['review.md'], mixed.files['review-earlier-1.md']]) assert.match(kept, /REAL PROBLEM[\s\S]*UNCLEAR PROBLEM/);
    const down = reviews((call) => (call.name === 'review-2' ? { code: 1, stderr: 'boom' } : { text: approve() }));
    assert.equal((await down.agent('review', 'reviewer', ctx())).verdict, 'APPROVE', 'a reviewer that could not answer is left out');
  });

  it('a run killed while its checks ran still has the answer it was working on (run T0-015)', async () => {
    let killed = false;
    const check = async (_c, state) => {
      if (killed) return { outcome: 'pass', sha: state.head, gates: ['G-005'] };
      killed = true;
      throw new Error('killed');
    };
    const files = { 'founder-answers.json': JSON.stringify([{ question: 'q', note: 'Already committed.', at: '2026-12-17T10:00:00.000Z' }]) };
    const w = world(() => ({ text: 'nothing to change' }), { innerChecks: 1, check, files });
    await assert.rejects(w.agent('implement', 'implementer', ctx()), /killed/);
    const state = { resume: { stage: 'implement', gate: 'founder_answer: q' }, steps: w.steps };
    assert.equal(unansweredQuestion(state, JSON.parse(w.files['founder-answers.json'])), undefined, 'the run can continue without a second answer');
    const resumed = await w.agent('implement', 'implementer', ctx());
    assert.deepEqual([resumed.outcome, resumed.sha, resumed.checked?.gates], ['pass', SHA, ['G-005']]);
  });

  it('a stop does not hide a question the implementer just asked, so an older answer cannot stand in for it', async () => {
    const answered = [{ question: 'q1', note: 'Already committed.', at: '2026-12-17T10:00:00.000Z' }];
    const stopDuringFix = async (text) => {
      let stopping = false;
      const reply = (_call, state) => {
        stopping = state.launches.length === 2;
        return { text: stopping ? text : 'nothing to change' };
      };
      const w = world(reply, { innerChecks: 1, check: async () => ({ outcome: 'fail', reason: 'gates failed: G-062' }), files: { 'founder-answers.json': JSON.stringify(answered) } });
      const { ports, records } = stubPorts();
      const engine = { ...ports, agent: w.agent, stopRequested: () => stopping };
      const result = await runTask({ blueprint, task: { id: 'T0-000' }, ports: engine, resume: { stage: 'implement', gate: 'founder_answer: q1', step: 1, returns: 0 } });
      const state = { resume: result.resume, steps: records.map((r) => ({ ...r, at: '2026-12-17T10:30:00.000Z' })) };
      return [result.status, result.resume.gate, unansweredQuestion(state, answered)];
    };
    assert.deepEqual(await stopDuringFix('NEEDS FOUNDER: q2'), ['waiting', 'founder_answer: q2', 'q2']);
    assert.deepEqual(await stopDuringFix('cut off'), ['waiting', STOPPED, undefined], 'work the stop cut short asked nothing');
  });

  it("the founder's answer does not let a fix pass without a commit", async () => {
    const files = { 'founder-answers.json': JSON.stringify([{ question: 'q', note: 'n', at: '2026-12-17T10:00:00.000Z' }]) };
    const w = world(() => ({ text: 'nothing to change' }), { innerChecks: 2, check: async () => ({ outcome: 'fail', reason: 'gates failed: G-062' }), files });
    const result = await w.agent('implement', 'implementer', ctx());
    assert.equal(result.outcome, 'waiting');
    assert.match(result.reason, /^founder_answer: implement made no new commit on a return/);
    assert.equal(w.launches.length, 2);
  });

  it("the founder's answer does not let a return pass without a commit after a fix that failed", async () => {
    const files = { 'founder-answers.json': JSON.stringify([{ question: 'q', note: 'n', at: '2026-12-17T10:00:00.000Z' }]) };
    const answer = (_call, state) => {
      if (state.launches.length === 2) Object.assign(state, { head: OTHER, status: ' M a.ts\n' });
      return { text: 'done' };
    };
    const check = async (_c, state) => (state.checks.length === 1 ? { outcome: 'fail', reason: 'gates failed: G-062' } : { outcome: 'pass', sha: state.head, gates: [] });
    const w = world(answer, { innerChecks: 1, check, files });
    const failed = await w.agent('implement', 'implementer', ctx());
    assert.match(failed.reason, /^uncommitted changes remain/);
    w.steps = [{ step: 2, stage: 'implement', ...failed, at: '2026-12-17T10:30:00.000Z' }];
    w.status = '';
    const back = await w.agent('implement', 'implementer', ctx({ history: [{ stage: 'implement' }] }));
    assert.match(String(back.reason), /^founder_answer: implement made no new commit on a return/);
  });

  it('a worktree that disappears pauses any agent stage; a head the judge really moved is still refused', async () => {
    for (const [stage, worker, text] of [['plan', 'planner', PLAN], ['review', 'reviewer', approve()], ['audit-tests', 'test-auditor', `VERDICT: PASS ${SHA}`], ['implement', 'implementer', 'done']]) {
      for (const answer of [{ text }, { code: 1, stderr: 'ENOENT' }]) {
        const lost = world((call, state) => ((state.head = ''), answer));
        const result = await lost.agent(stage, worker, ctx());
        assert.equal(result.outcome, 'waiting', stage);
        assert.match(result.reason, /^machine problem: /);
      }
      const gone = world(() => ({ text }));
      gone.head = '';
      assert.deepEqual([(await gone.agent(stage, worker, ctx())).outcome, gone.launches.length], ['waiting', 0], `${stage}: no agent starts without a worktree`);
    }
    const moved = world((call, state) => ((state.head = OTHER), { text: approve() }));
    assert.equal((await moved.agent('review', 'reviewer', ctx())).outcome, 'error');
  });

  it("every read-only stage runs on main's skills and puts the branch's back, however it ends", async () => {
    const order = (w) => w.launches.map((l) => l.stage);
    const seen = [];
    const w = world((call, state) => (seen.push([call.stage, [...state.swaps]]), call.stage === 'plan' ? { text: PLAN } : call.stage === 'implement' ? ((state.head = OTHER), { text: 'done' }) : { text: approve(state.head) }));
    await w.agent('plan', 'planner', ctx());
    assert.deepEqual(seen.slice(-2), [['plan', ['main']], [SCORE, ['main']]], 'swapped in before the agent starts, and its grader too');
    assert.deepEqual(w.swaps, ['main', 'branch'], 'and back after its grade');
    await w.agent('implement', 'implementer', ctx());
    assert.deepEqual(w.swaps, ['main', 'branch'], 'the implementer edits the branch, so it keeps the branch');
    await w.agent('review', 'reviewer', ctx());
    assert.deepEqual(seen.slice(-2), [['review', ['main', 'branch', 'main']], [SCORE, ['main', 'branch', 'main']]], 'the review and its grader ran on main');
    assert.deepEqual(w.swaps.slice(2), ['main', 'branch']);
    assert.deepEqual(order(w), ['plan', SCORE, 'implement', 'review', SCORE]);
    const prompt = (s) => w.launches.find((l) => l.stage === s).prompt;
    assert.match(prompt('review'), /holds main's skills[\s\S]*git show HEAD:<path>/, 'a judge is told whose skills it reads');
    assert.match(prompt('plan'), /holds main's skills/, 'the planner too');
    assert.doesNotMatch(prompt('implement'), /holds main's skills/);

    const stopped = world(() => {
      throw new StopRequested();
    });
    await assert.rejects(stopped.agent('review', 'reviewer', ctx()), StopRequested);
    assert.deepEqual(stopped.swaps, ['main', 'branch'], 'a stop in the middle still puts the branch back');

    const refused = world(() => ({ text: approve() }), { swap: "cannot read main's instructions: x" });
    const result = await refused.agent('review', 'reviewer', ctx());
    assert.deepEqual([result.outcome, refused.launches.length], ['waiting', 0], 'no judge runs on the branch\'s skills');
    assert.match(result.reason, /^machine problem: cannot read main's instructions/);

    const graded = world(() => ({ text: 'LABEL: sound' }));
    await graded.grade('task-outcome', { x: 'y' });
    assert.deepEqual(graded.swaps, ['main', 'branch'], 'a grade outside a stage too');
    assert.match(graded.launches[0].prompt, /holds main's skills[\s\S]*git show HEAD:<path>/, 'a grader is told whose skills it reads');
  });

  // FD-003: verify's checks run inside implement, and a failure goes back to the same session before the stage ends
  const fixWorld = (checks, { fix = (state) => (state.head = state.head === OTHER ? 'c'.repeat(40) : OTHER), rounds = 2 } = {}) => {
    const results = [...checks];
    return world((call, state) => {
      if (call.stage === 'implement') return fix(state, call), { usage: { costUsd: 1, turns: 2, durationMs: 10, sessionId: 'S' }, text: 'done' };
      return { text: 'other' };
    }, { builderSession: 'resume', innerChecks: rounds, check: (_c, state) => ({ sha: state.head, ...results.shift() }) });
  };
  it("implement passes verify's checks before it hands off, and a failure is fixed in the same session", async () => {
    const clean = fixWorld([{ outcome: 'pass', gates: ['G-005'] }]);
    const first = await clean.agent('implement', 'implementer', ctx());
    assert.deepEqual([first.outcome, first.checked], ['pass', { sha: OTHER, gates: ['G-005'] }]);
    assert.equal(clean.launches.length, 1, 'a commit that passes needs no fix');
    assert.equal(first.innerFixes, undefined);

    const fixed = fixWorld([{ outcome: 'fail', reason: 'gates failed: G-034', log: 'G-034 lint' }, { outcome: 'pass', gates: ['G-034'] }]);
    const result = await fixed.agent('implement', 'implementer', ctx());
    assert.equal(result.outcome, 'pass');
    assert.deepEqual(result.checked, { sha: 'c'.repeat(40), gates: ['G-034'] }, 'the fix commit is the one checked');
    assert.deepEqual(result.innerFixes, ['gates failed: G-034']);
    assert.deepEqual(fixed.checks, [OTHER, 'c'.repeat(40)]);
    const fix = fixed.launches[1];
    assert.equal(fix.name, 'implement-fix-1');
    assert.equal(fix.resume, 'S', 'the fix resumes the builder session');
    assert.match(fix.prompt, /Why the run came back[\s\S]*verify's checks on your commit b{40}, run before you hand off \(round 1 of 2\): gates failed: G-034[\s\S]*G-034 lint/);
    assert.match(fixed.files['implement-check-1.log'], /G-034 lint/);
    assert.equal(result.usage.costUsd, 1, "one session's launches cost what its total says, not the sum");
    assert.equal(result.usage.turns, 4);
  });

  it('the inner checks stop after their rounds, leave a check the machine could not run to verify, and pause on no commit', async () => {
    const stubborn = fixWorld([{ outcome: 'fail', reason: 'one' }, { outcome: 'fail', reason: 'two' }, { outcome: 'fail', reason: 'three' }]);
    const out = await stubborn.agent('implement', 'implementer', ctx());
    assert.equal(out.outcome, 'pass', 'verify then fails it and the run returns as before');
    assert.equal(out.checked, undefined, 'a commit that failed is never marked as checked');
    assert.deepEqual(out.innerFixes, ['one', 'two']);
    assert.equal(stubborn.launches.length, 3, 'the first attempt and two fixes');

    const machine = fixWorld([{ outcome: 'waiting', reason: 'machine problem: pnpm missing' }]);
    const left = await machine.agent('implement', 'implementer', ctx());
    assert.deepEqual([left.outcome, left.checked, machine.launches.length], ['pass', undefined, 1]);

    let n = 0;
    const idle = fixWorld([{ outcome: 'fail', reason: 'gates failed: G-062' }], { fix: (state) => (n += 1) === 1 && (state.head = OTHER) });
    const asked = await idle.agent('implement', 'implementer', ctx());
    assert.equal(asked.outcome, 'waiting');
    assert.match(asked.reason, /^founder_answer: implement made no new commit on a return/);

    const off = fixWorld([{ outcome: 'fail', reason: 'x' }], { rounds: 0 });
    assert.equal((await off.agent('implement', 'implementer', ctx())).checked, undefined, 'innerChecks 0 runs no checks');
    assert.equal(off.checks, undefined);
  });

  it('an answer never lets a task through with no change at all', async () => {
    const w = world(() => ({ text: 'nothing' }), { changed: [], files: { 'founder-answers.json': JSON.stringify([{ question: 'q', note: 'n', at: '2026-12-17T10:00:00.000Z' }]) } });
    assert.equal((await w.agent('implement', 'implementer', ctx())).outcome, 'waiting', 'it goes back to the founder, never through');
  });

  it('an agent that crashes or gives no verdict for the commit judged nothing, so the run pauses', async () => {
    for (const [answer, why] of [
      [{ code: 1, stderr: 'boom' }, /review gave no answer: claude-code exited 1 \(see review\.log\)/],
      [{ code: -1, stderr: 'spawn claude ENOENT' }, /exited -1: spawn claude ENOENT/],
      [{ error: 'no final message' }, /no final message/],
      [{ text: 'I ran out of time' }, /review gave no verdict/],
      [{ text: approve(OTHER) }, /review gave no verdict/],
    ]) {
      const result = await world(() => answer).agent('review', 'reviewer', ctx());
      assert.equal(result.outcome, 'waiting', String(why));
      assert.match(result.reason, /^machine problem: /);
      assert.match(result.reason, why);
    }
    const cut = world((call, state) => ((state.head = OTHER), { code: 1, stderr: 'boom' }));
    assert.deepEqual(await cut.agent('implement', 'implementer', ctx()).then((r) => [r.outcome, r.startSha]), ['waiting', SHA]);
    const stopped = world((call, state) => {
      state.head = OTHER;
      throw new StopRequested();
    });
    const interrupted = ctx();
    await assert.rejects(stopped.agent('implement', 'implementer', interrupted), StopRequested);
    assert.equal(interrupted.startSha, SHA);
  });

  it('a run killed outright during implement keeps the commit the attempt made', async () => {
    const killed = world((call, state) => {
      state.head = OTHER;
      throw new Error('killed');
    });
    await assert.rejects(killed.agent('implement', 'implementer', ctx()), /killed/);
    assert.equal(killed.files['implement-start.txt'], `${SHA}\n`);
    const resumed = world(() => ({ text: 'already committed' }), { files: killed.files });
    resumed.head = OTHER;
    const result = await resumed.agent('implement', 'implementer', ctx({ history: [{ stage: 'implement' }] }));
    assert.deepEqual([result.outcome, result.sha], ['pass', OTHER]);
    assert.equal(resumed.files['implement-start.txt'], '', 'the next attempt measures from its own start');
  });

  it('a passing plan and every review are graded on the quick model, in scores.json', async () => {
    const w = world((call) => (call.stage === SCORE ? { text: 'clear\n\nLABEL: sound' } : { text: call.stage === 'plan' ? PLAN : approve() }));
    await w.agent('plan', 'planner', ctx());
    await w.agent('review', 'reviewer', ctx());
    const graded = scores(w);
    assert.deepEqual(graded.map((s) => s.scorer), ['plan-quality', 'review-quality']);
    assert.deepEqual(graded.map((s) => s.harness), ['claude-code', 'claude-code']);
    assert.deepEqual(w.launches.filter((l) => l.stage === SCORE).map((l) => [l.model, l.effort]), [['claude-sonnet-5-6', 'high'], ['claude-sonnet-5-6', 'high']]);
    assert.ok(graded.every((s) => s.usage.costUsd === 0.5 && (s.label || s.error)));
    assert.deepEqual(w.launches.filter((l) => l.stage === SCORE).map((l) => l.name), ['score-plan-quality', 'score-review-quality']);
  });

  it('a review of a sensitive module runs on the reviewer\'s harness, at the final model and extra-high effort', async () => {
    const sensitive = world(() => ({ text: approve() }), { sensitive: ['modules/payments'] });
    await sensitive.agent('review', 'reviewer', ctx());
    const call = sensitive.launches.find((l) => l.stage === 'review');
    assert.deepEqual([harnesses[call.type].provider, call.model, call.effort], [harnesses[builderType].provider, 'claude-opus-5-6', 'xhigh']);
  });

  it('a plan whose front matter does not pass goes back to the planner, ungraded', async () => {
    const w = world(() => ({ text: PLAN.replace('    failsWhen: f\n', '') }));
    const result = await w.agent('plan', 'planner', ctx());
    assert.equal(result.outcome, 'revise');
    assert.match(result.reason, /criteria\[0\] has no failsWhen/);
    assert.equal(w.files['scores.json'], undefined);
  });

  it('the reviews get the test audit and e2e\'s results; every stage\'s answer and log are saved; the worker\'s model is used on its own harness', async () => {
    const w = world((call) => ({ text: approve(), stderr: `stderr of ${call.stage}` }), { files: { 'audit-tests.md': 'AC-1 is proved by tests/a.test.mjs', 'e2e.md': 'checkout flow passed' } });
    await w.agent('review', 'reviewer', ctx());
    assert.match(prompts(w, 'review')[0], /## audit-tests\.md\n\nAC-1 is proved by tests\/a\.test\.mjs/);
    // e2e runs before review (FD-005), so the panel reads how the change behaved in the running app
    assert.match(prompts(w, 'review')[0], /## e2e\.md\n\ncheckout flow passed/);
    assert.equal(w.files['review.md'], `${approve()}\n`);
    assert.equal(w.files['review.log'], 'exit 0\nstderr of review');
    assert.deepEqual([w.launches[0].type, w.launches[0].model, w.launches[0].effort], ['claude-code', 'claude-opus-5-6', 'xhigh']);
  });

  it('reviews are tiered: a quick test audit and grader; only a deep change is reviewed, on the final model', async () => {
    const at = (w, stage) => w.launches.find((l) => l.stage === stage);
    const audit = world(() => ({ text: `ok\nVERDICT: PASS ${SHA}` }));
    await audit.agent('audit-tests', 'test-auditor', ctx());
    assert.equal(at(audit, 'audit-tests').model, 'claude-sonnet-5-6');
    for (const deep of [{ sensitive: ['payments'] }, { sensitive: [], changed: ['a', 'b', 'c', 'd', 'e'] }]) {
      const w = world(() => ({ text: approve() }), deep);
      assert.equal((await w.agent('review', 'reviewer', ctx())).verdict, 'APPROVE');
      assert.deepEqual([at(w, 'review').model, at(w, 'review').effort], ['claude-opus-5-6', 'xhigh'], JSON.stringify(deep));
      assert.equal(at(w, SCORE).model, 'claude-sonnet-5-6', 'the review-quality grader runs on the quick model');
    }
    for (const changed of [['a', 'b', 'c', 'd'], ['a', 'b', 'c', 'd', 'docs/e.md', 'docs/f.md']]) {
      const shallow = world(() => ({ text: approve() }), { sensitive: [], changed });
      const result = await shallow.agent('review', 'reviewer', ctx());
      assert.deepEqual([result.outcome, result.verdict, shallow.launches.length], ['pass', 'SHALLOW', 0], changed.join());
      assert.match(shallow.files['review.md'], new RegExp(`\nVERDICT: SHALLOW ${SHA}\n$`));
      assert.equal(shallow.verdicts.review, 'SHALLOW');
    }
    const plan = world(() => ({ text: PLAN }));
    await plan.agent('plan', 'planner', ctx());
    assert.deepEqual([at(plan, 'plan').model, at(plan, 'plan').effort], [workers.planner.harness.model, undefined]);
  });

  // FD-004: a deep change is reviewed by a panel of models from different providers
  const PANEL = { review: [{ harness: 'claude-code', model: 'final', effort: 'high' }, { harness: 'claude-code', model: 'claude-fable-5-2' }, { harness: 'codex', model: 'gpt-6.3-astra', effort: 'high' }] };
  it('a panel reviews a deep change at once, each member fresh and given the same prompt; all approving passes', async () => {
    const w = world(() => ({ text: approve() }), { panels: PANEL });
    const result = await w.agent('review', 'reviewer', ctx());
    const reviews = w.launches.filter((l) => l.stage === 'review').sort((a, b) => a.name.localeCompare(b.name));
    assert.deepEqual(reviews.map((l) => [l.name, l.type, l.model, l.effort]), [['review-1', 'claude-code', 'claude-opus-5-6', 'high'], ['review-2', 'claude-code', 'claude-fable-5-2', undefined], ['review-3', 'codex', 'gpt-6.3-astra', 'high']], "a member's effort wins over its tier's; a raw model id has no tier, so the harness picks");
    assert.ok(reviews.every((l) => l.prompt === reviews[0].prompt && l.withIdentity === false && !l.resume), 'same prompt, no identity, no resumed session');
    assert.deepEqual([result.outcome, result.verdict, result.usage.costUsd], ['pass', 'APPROVE', 1.5]);
    assert.equal(result.harness, 'codex', 'the pull request names a reviewer from another provider than the builder');
    assert.match(w.files['review.md'], new RegExp(`## reviewer 2 \\(claude-code, claude-fable-5-2\\): APPROVE[\\s\\S]*\nVERDICT: APPROVE ${SHA}\n$`));
    assert.ok(w.files['review-3.md'] && w.files['review-3.log'], 'each member keeps its own review and log');
  });

  it('one member asking for changes fails the panel, and its findings go back to the implementer', async () => {
    const w = world((call) => (call.type === 'codex' ? { text: `null deref in x.ts:3\n\nVERDICT: CHANGES REQUESTED ${SHA}` } : { text: approve() }), { panels: PANEL });
    const result = await w.agent('review', 'reviewer', ctx());
    assert.deepEqual([result.outcome, result.verdict], ['fail', 'CHANGES REQUESTED']);
    assert.match(result.log, /^reviewer 3 \(codex, gpt-6\.3-astra\):\nnull deref in x\.ts:3/);
    assert.match(w.files['review.md'], new RegExp(`\nVERDICT: CHANGES REQUESTED ${SHA}\n$`));
  });

  it('a member that cannot answer is left out and named; with no answer at all the run waits', async () => {
    const down = world((call) => (call.type === 'codex' ? { code: 1, stderr: 'codex: not logged in' } : { text: approve() }), { panels: PANEL });
    const r1 = await down.agent('review', 'reviewer', ctx());
    assert.deepEqual([r1.outcome, r1.verdict], ['pass', 'APPROVE']);
    assert.match(down.files['review.md'], /## Not answered\n\n- reviewer 3 \(codex, gpt-6\.3-astra\): codex exited 1/);
    assert.deepEqual(r1.panel.map((m) => m.verdict), ['APPROVE', 'APPROVE', null]);
    const none = world(() => ({ code: 1, stderr: 'boom' }), { panels: PANEL });
    const r2 = await none.agent('review', 'reviewer', ctx());
    assert.equal(r2.outcome, 'waiting');
    assert.match(r2.reason, /^machine problem: no review panel member gave a verdict: reviewer 1 \(claude-code, claude-opus-5-6\): claude-code exited 1/);
  });

  it('a change needs a review when it is deep or touches an ADR, however small (founder decision, 2026-12-24)', () => {
    assert.equal(needsReview({ sensitive: ['payments'], files: ['a'] }), true);
    assert.equal(needsReview({ files: ['a', 'b', 'c', 'd', 'e'] }), true);
    assert.equal(needsReview({ files: ['docs/adr/0057-new-decision.md'] }), true);
    assert.equal(needsReview({ files: ['a', 'docs/adr/0004-old-decision.md'] }), true);
    assert.equal(needsReview({ files: ['docs/adr/README.md', 'docs/guides/updating-an-adr.md', 'docs/x.md'] }), false, 'documents about ADRs are not ADRs');
    assert.equal(needsReview({}), false);
  });

  it('the pull request names a reviewer exactly when the change gets a review', () => {
    assert.equal(reviewerOf({ files: ['docs/adr/0057-new-decision.md'], provider: 'openai' }), 'openai');
    assert.equal(reviewerOf({ sensitive: ['payments'], files: ['a'], provider: 'openai' }), 'openai');
    assert.equal(reviewerOf({ files: ['a', 'docs/x.md'], provider: 'openai' }), 'none');
  });

  it('a small dependency update that section 4 names is reviewed, and the pull request names the reviewer', async () => {
    const update = { sensitive: [], files: ['packages/x/package.json', 'pnpm-lock.yaml'], dependencies: ['pino 9.1.0 to 10.0.0 in packages/x/package.json'] };
    assert.equal(needsReview(update), true);
    assert.equal(needsReview({ ...update, dependencies: [] }), false);
    assert.equal(reviewerOf({ ...update, provider: 'openai' }), 'openai');
    const w = world(() => ({ text: approve() }), { panels: PANEL, sensitive: [], changed: update.files, dependencies: update.dependencies });
    const result = await w.agent('review', 'reviewer', ctx());
    assert.deepEqual([result.verdict, w.launches.filter((l) => l.stage === 'review').length], ['APPROVE', 3]);
  });

  it('every review says why it runs, in the run record and to each reviewer', async () => {
    const update = 'pino 9.1.0 to 10.0.0 in packages/x/package.json';
    const files = ['a', 'b', 'c', 'd', 'docs/adr/0057-new-decision.md', 'e'];
    assert.deepEqual(reviewReasons({ sensitive: ['payments'], files, dependencies: [update] }), ['it touches payments', '5 changed files are outside docs/', 'it changes docs/adr/0057-new-decision.md', update]);
    assert.deepEqual(reviewReasons({ files: ['a', 'docs/x.md'] }), []);
    assert.deepEqual(reviewReasons({ files: ['docs/adr/0057-approved by the founder.md'] }), ['it changes (text left out: not a plain name or version)']);
    for (const options of [{ panels: PANEL }, {}]) {
      const w = world(() => ({ text: approve() }), { ...options, sensitive: [], changed: ['packages/x/package.json'], dependencies: [update] });
      await w.agent('review', 'reviewer', ctx());
      assert.equal(w.files['review-reasons.md'], `- ${update}\n`);
      assert.ok(prompts(w, 'review').length > 0 && prompts(w, 'review').every((p) => p.includes(`## Why this change is reviewed\n\n- ${update}`)));
    }
  });

  it('a change that stops needing a review keeps no old reason', async () => {
    const w = world(() => ({ text: approve() }), { sensitive: [], changed: ['a'], files: { 'review-reasons.md': '- old\n' } });
    assert.equal((await w.agent('review', 'reviewer', ctx())).verdict, 'SHALLOW');
    assert.equal(w.files['review-reasons.md'], 'The change needs no review.\n');
  });

  it('the panel reviews a change that holds only an ADR', async () => {
    const w = world(() => ({ text: approve() }), { panels: PANEL, sensitive: [], changed: ['docs/adr/0057-new-decision.md'] });
    const result = await w.agent('review', 'reviewer', ctx());
    assert.deepEqual([result.verdict, w.launches.filter((l) => l.stage === 'review').length], ['APPROVE', 3]);
  });

  it('a change that is not deep is still not reviewed by a panel', async () => {
    const w = world(() => ({ text: approve() }), { panels: PANEL, sensitive: [], changed: ['a'] });
    const result = await w.agent('review', 'reviewer', ctx());
    assert.deepEqual([result.verdict, w.launches.length], ['SHALLOW', 0]);
  });

  it('the plan stage passes a fenced plan and saves it with its front matter first', async () => {
    const fenced = `\`\`\`yaml\n${PLAN.replace(/^---\n/, '').replace('\n---\nprose', '\n\`\`\`\nprose')}`;
    const w = world(() => ({ text: fenced }));
    const result = await w.agent('plan', 'planner', ctx());
    assert.equal(result.outcome, 'pass', result.reason);
    assert.equal(w.files['plan.md'], PLAN);
  });

  const OUT_CODEX = { code: 1, stderr: "user\nR-OPS-007: a size and rate limit\nERROR: You've hit your usage limit. Try again at Dec 19th, 2026 6:12 PM." };
  const OUT_CLAUDE = { code: 1, stdout: JSON.stringify({ type: 'result', is_error: true, api_error_status: 429, api_error_type: 'rate_limit_error' }) };
  const OUT = (call) => (call.type === 'codex' ? OUT_CODEX : OUT_CLAUDE);

  it('a review whose provider is out goes on in a fresh Claude Code session at extra high effort for money code', async () => {
    const w = world((call) => (call.type === FALLBACK_REVIEWER ? { text: approve() } : OUT(call)), { sensitive: ['payments'], reviewerOn: 'codex' });
    const result = await w.agent('review', 'reviewer', ctx());
    w.launches = w.launches.filter((l) => l.stage === 'review');
    assert.equal(w.launches.length, 2);
    assert.equal(w.launches[0].type, 'codex', 'the review starts on its worker\'s harness');
    assert.deepEqual([w.launches[1].type, w.launches[1].effort, w.launches[1].withIdentity], [FALLBACK_REVIEWER, 'xhigh', false]);
    assert.equal(w.launches[1].prompt, w.launches[0].prompt, 'the fallback gets the same prompt and nothing more');
    assert.deepEqual([result.outcome, result.verdict, result.harness, result.fallback.from, result.fallback.effort], ['pass', 'APPROVE', FALLBACK_REVIEWER, w.launches[0].type, 'xhigh']);
    assert.match(w.files['review-fallback.log'], /^exit 0/);
  });

  it('an outage with no fallback, or of the fallback too, pauses the run; a crash pauses it too, with no fallback', async () => {
    const both = world(OUT, { sensitive: ['payments'], reviewerOn: 'codex' });
    const r1 = await both.agent('review', 'reviewer', ctx());
    assert.equal(r1.outcome, 'waiting');
    assert.match(r1.reason, /^provider outage: codex: ERROR: You've hit your usage limit.*; claude-code: API error 429/);
    const implement = world(OUT);
    const r2 = await implement.agent('implement', 'implementer', ctx());
    assert.deepEqual([r2.outcome, implement.launches.length], ['waiting', 1]);
    assert.match(r2.reason, /^provider outage: /);
    const broken = world(() => ({ code: 2, stderr: 'user\nR-OPS-007: a size and rate limit\nERROR: failed to spawn sandboxed process' }), { sensitive: ['payments'], reviewerOn: 'codex' });
    const r3 = await broken.agent('review', 'reviewer', ctx());
    assert.deepEqual([r3.outcome, broken.launches.filter((l) => l.stage === 'review').length], ['waiting', 1]);
    assert.match(r3.reason, /^machine problem: review gave no answer: codex exited 2 \(see review\.log\)/);
  });

  it('the fallback reviewer runs on the stage\'s tier', async () => {
    const w = world((call) => (call.type === FALLBACK_REVIEWER ? { text: approve() } : OUT(call)), { sensitive: ['payments'], reviewerOn: 'codex' });
    await w.agent('review', 'reviewer', ctx());
    assert.equal(w.launches.find((l) => l.name === 'review-fallback').model, 'claude-opus-5-6');
  });

  it('an implement attempt an outage interrupted keeps its commit when the run resumes', async () => {
    const w = world((call, world) => {
      if (w.launches.length === 1) return (world.head = OTHER), OUT_CLAUDE;
      return { text: 'nothing left to do' };
    });
    const first = await w.agent('implement', 'implementer', ctx());
    assert.deepEqual([first.outcome, first.startSha], ['waiting', SHA]);
    const resumed = await w.agent('implement', 'implementer', ctx({ startSha: first.startSha, history: [{ stage: 'implement' }] }));
    assert.deepEqual([resumed.outcome, resumed.sha], ['pass', OTHER]);
  });

  it('after GitHub updated the branch from main, implement passes without an agent', async () => {
    const w = world(() => ({ text: 'x' }));
    const result = await w.agent('implement', 'implementer', ctx({ lastFailure: { stage: 'merge', kind: 'behind' } }));
    assert.deepEqual([result.outcome, w.launches.length], ['pass', 0]);
  });

  it('a judge that edits a file that was already changed is caught by its content', async () => {
    const w = world((call, state) => ((state.digest = 'after'), { text: approve() }));
    w.status = ' M modules/orders/a.ts\n';
    w.digest = 'before';
    assert.match((await w.agent('review', 'reviewer', ctx())).reason, /changed files that were already changed:\n M modules\/orders\/a\.ts/);
  });

  it('a grader\'s edit is blamed on the grader: the stage it graded is not refused, but the run stops', async () => {
    const w = world((call, state) => (call.stage === SCORE ? ((state.status = ' M x\n'), { text: 'LABEL: sound' }) : { text: approve() }));
    const result = await w.agent('review', 'reviewer', ctx());
    assert.equal(result.outcome, 'error');
    assert.match(result.reason, /^the review-quality grader after review: the grader changed the worktree/);
    assert.equal(w.verdicts.review, 'APPROVE');
    assert.match(scores(w)[0].error, /the grader changed the worktree/);
  });

  it('a grader that edits files is recorded as such, and an unreadable scores.json is started again', async () => {
    const w = world((call, state) => (call.stage === SCORE ? ((state.status = ' M x\n'), { text: 'LABEL: sound' }) : { text: approve() }), { files: { 'scores.json': '{not json' } });
    const entry = await w.grade('review-quality', 'claude-code', { 'The review': 'r' });
    assert.match(entry.error, /the grader changed the worktree/);
    assert.equal(entry.note, 'scores.json could not be read and was started again');
    assert.equal(scores(w).length, 1);
  });
});

// T0-134: what the first real runs showed the runtime got wrong when the machine, not the change, was at fault
describe('machine problems, the run lock and stopping', () => {
  const temp = (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-recovery-'));
    t.after(() => {
      // a process whose id a test wrote to <name>.pid ends with the test even when an assertion failed before the
      // runtime stopped it; on Windows ending a child does not end the children it started (factory/DECISIONS.md FD-001)
      for (const name of readdirSync(dir).filter((n) => n.endsWith('.pid'))) {
        const pid = Number(readFileSync(path.join(dir, name), 'utf8'));
        if (pid && processAlive(pid)) process.kill(pid);
      }
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    });
    return dir;
  };
  const CATALOGUE = 'gates:\n  - {id: G-901, when: [pr], status: exists, ci_job: docs-gate, command: one}\n  - {id: G-902, when: [pr], status: exists, ci_job: docs-gate, command: two}\n';
  const putGates = (dir, text) => {
    rmSync(path.join(dir, 'docs/testing/gates'), { recursive: true, force: true });
    mkdirSync(path.join(dir, 'docs/testing/gates'), { recursive: true });
    for (const g of parse(text).gates) writeFileSync(path.join(dir, `docs/testing/gates/${g.id}.yaml`), stringify(g));
  };
  async function verifyWith(dir, { heads = [SHA], status = '', statusCode = 0, gates = {} }) {
    mkdirSync(path.join(dir, 'docs/testing'), { recursive: true });
    putGates(dir, CATALOGUE);
    const answers = [...heads];
    const sys = {
      run: async (cmd, args) => (args[0] === 'rev-parse' ? { code: 0, stdout: `${answers.length > 1 ? answers.shift() : answers[0]}\n`, stderr: '' } : { code: statusCode, stdout: status, stderr: statusCode ? 'fatal: index file corrupt\n' : '' }),
      shell: async (line) => ({ code: 0, stdout: '', stderr: '', ...gates[line] }),
    };
    return verify(sys, { cwd: dir, recordDir: path.join(dir, 'record'), python: 'python' });
  }

  it('verify blames the change only when its gates could start and the worktree stayed whole', async (t) => {
    const dir = temp(t);
    mkdirSync(path.join(dir, 'record'));
    const red = { one: { code: 1, stdout: 'ERROR: a broken link' } };
    const real = await verifyWith(dir, { gates: red });
    assert.deepEqual([real.outcome, real.reason.includes('G-901')], ['fail', true], 'a real gate failure still goes to implement');
    assert.equal((await verifyWith(dir, { gates: red, status: ' M docs/a.md\n' })).outcome, 'fail', 'a file a gate rewrote is not a lost file');

    const noCatalogue = path.join(dir, 'empty');
    mkdirSync(noCatalogue);
    const sys = { run: async () => ({ code: 0, stdout: `${SHA}\n`, stderr: '' }) };
    assert.equal((await verify(sys, { cwd: noCatalogue, recordDir: noCatalogue, python: 'p' })).outcome, 'waiting', 'half the worktree is gone');

    const paused = async (input, why) => {
      const result = await verifyWith(dir, input);
      assert.equal(result.outcome, 'waiting', String(why));
      assert.match(result.reason, why);
    };
    await paused({ heads: [''] }, /^machine problem: the worktree is missing or is not a git worktree/);
    await paused({ heads: [SHA, ''], gates: red }, /its head was a{40} and is now unreadable/);
    await paused({ heads: [SHA, OTHER] }, /is now b{40}/);
    await paused({ gates: red, status: ' D .agents/hooks.json\n D factory/factory.yaml\n' }, /2 tracked file\(s\) disappeared .*\.agents\/hooks\.json first/);
    await assert.rejects(verifyWith(dir, { gates: red, statusCode: 128 }), { name: 'MachineProblem', message: /index file corrupt/ }, 'whether files are lost is not known');
    await paused({ gates: { ...red, two: { code: 1, stderr: `'"python"' is not recognized as an internal or external command,\r\noperable program or batch file.` } } }, /gate G-902 could not start \(two\): '"python"' is not recognized/);
  });

  it('a failed gate tells the implementer how to fix its cause (FD-007)', async (t) => {
    const dir = temp(t);
    mkdirSync(path.join(dir, 'record'));
    mkdirSync(path.join(dir, 'docs/testing'), { recursive: true });
    const sys = {
      run: async () => ({ code: 0, stdout: `${SHA}\n`, stderr: '' }),
      shell: async (line) => (line === 'one' ? { code: 1, stdout: 'ERROR: a broken link', stderr: '' } : { code: 0, stdout: '', stderr: '' }),
    };
    putGates(dir, CATALOGUE.replace('command: one}', 'command: one, fix: Fix the link in the document the message names.}'));
    const failed = await verify(sys, { cwd: dir, recordDir: path.join(dir, 'record'), python: 'python' });
    assert.match(failed.log, /^G-901 \(one\) exited 1\nfix: Fix the link in the document the message names\.\nERROR: a broken link/);
    putGates(dir, CATALOGUE);
    assert.doesNotMatch((await verify(sys, { cwd: dir, recordDir: path.join(dir, 'record'), python: 'python' })).log, /fix:/, 'a gate with no fix adds no empty line');
  });

  // T0-152: verify runs CI's pull-request job too, on the body publish will send, before anything is pushed
  async function verifyPullRequest(dir, { fail = {}, notStarted, gitFails } = {}) {
    mkdirSync(path.join(dir, 'docs/testing'), { recursive: true });
    mkdirSync(path.join(dir, 'record'), { recursive: true });
    putGates(dir, CATALOGUE);
    const calls = [];
    const sys = {
      run: async (cmd, args) => {
        calls.push([cmd, ...args]);
        if (cmd === 'git' && args[0] === gitFails) return { code: 128, stdout: '', stderr: 'fatal: bad object\n' };
        if (args[0] === 'rev-parse') return { code: 0, stdout: `${SHA}\n`, stderr: '' };
        if (args[0] === 'rev-list') return { code: 0, stdout: `${SHA}\n${OTHER}\n`, stderr: '' };
        if (args[0] === 'log') return { code: 0, stdout: 'feat(x): y\n\nTask: T0-001\n', stderr: '' };
        if (args[0] === 'diff-tree' || args[0] === 'diff') return { code: 0, stdout: 'a.md\n', stderr: '' };
        const tool = args.find((a) => a.startsWith('tools/'));
        if (tool && notStarted === tool) return { code: -1, stdout: '', stderr: 'spawn python ENOENT', notStarted: true };
        if (tool && fail[tool]) return { code: 1, stdout: fail[tool], stderr: '' };
        return { code: 0, stdout: '', stderr: '' };
      },
      shell: async () => ({ code: 0, stdout: '', stderr: '' }),
    };
    let asked;
    const pullRequest = async (count) => ((asked = count), { title: 'docs(repo): a title', body: `ran ${count} gates\n\nTask: T0-001\n`, branch: 'docs/t0-001-x' });
    const result = await verify(sys, { cwd: dir, recordDir: path.join(dir, 'record'), python: 'py', pullRequest });
    return { result, calls, asked, record: JSON.parse(readFileSync(path.join(dir, 'record', 'verify.json'), 'utf8')) };
  }

  it("verify runs the pull-request job's checks on the body publish sends, and fails naming them", async (t) => {
    const dir = temp(t);
    const green = await verifyPullRequest(dir);
    assert.equal(green.result.outcome, 'pass');
    assert.deepEqual(green.record.results.map((r) => r.id), ['G-901', 'G-902', 'G-002', 'G-001', 'G-065', 'G-063']);
    assert.equal(green.asked, 6, 'the body names the number of checks verify runs');
    assert.equal(green.result.gates, 6, 'and publish reports the same number');
    assert.equal(readFileSync(path.join(dir, 'record', 'pr-draft-body.md'), 'utf8'), 'ran 6 gates\n\nTask: T0-001\n', 'the checked body is the one the builder gave');
    const title = green.calls.find((c) => c.includes('--pr-title'));
    assert.deepEqual(title.slice(0, 5), ['py', '-I', 'tools/check_commit.py', '--pr-title', 'docs(repo): a title']);
    assert.ok(title.includes('--branch') && title.includes('docs/t0-001-x'));
    assert.equal(green.calls.filter((c) => c.includes('--message')).length, 2, 'every commit message on the branch is checked');
    assert.ok(green.calls.some((c) => c.includes('tools/check_pr_scope.py') && c.includes('origin/main')));
    assert.ok(green.calls.some((c) => c.includes('tools/check_adr_immutable.py')));
    const red = await verifyPullRequest(dir, { fail: { 'tools/check_commit.py': 'ERROR subject is 90 characters; the limit is 72' } });
    assert.equal(red.result.outcome, 'fail');
    assert.match(red.result.reason, /gates failed: G-002, G-001/);
    assert.match(red.result.log, /subject is 90 characters/);
    const scope = await verifyPullRequest(dir, { fail: { 'tools/check_pr_scope.py': 'ERROR tests must merge first' } });
    assert.match(scope.result.reason, /gates failed: G-065$/);
    const broken = await verifyPullRequest(dir, { notStarted: 'tools/check_adr_immutable.py' });
    assert.equal(broken.result.outcome, 'waiting');
    assert.match(broken.result.reason, /gate G-063 could not start/);
  });

  it('a commit that git cannot list or read pauses verify, and never passes as a checked one', async (t) => {
    const dir = temp(t);
    for (const gitFails of ['rev-list', 'log', 'diff-tree']) await assert.rejects(verifyPullRequest(dir, { gitFails }), { name: 'MachineProblem', message: /fatal: bad object/ }, gitFails);
  });

  it('the plan title check runs the real commit checker', async () => {
    const python = await resolvePython(run, [ROOT]);
    assert.deepEqual(await titleProblems(run, python, ROOT, 'T0-001', 'docs(repo): a short title'), []);
    const long = await titleProblems(run, python, ROOT, 'T0-001', `docs(adr): ${'x'.repeat(80)}`);
    assert.ok(long.some((p) => /the limit is 72/.test(p)), long.join('\n'));
    assert.ok((await titleProblems(run, python, ROOT, 'T0-001', 'Not a subject.')).length > 0);
  });

  it('only the shell itself not finding a gate counts as a gate that could not start', async () => {
    assert.ok(cannotStart(await shell('no-such-program-t0134 --check', { cwd: ROOT })), 'the real shell on this machine');
    assert.ok(cannotStart(await shell('"./no-such-dir-t0134/python" -I x.py', { cwd: ROOT })), 'an interpreter whose directory is gone');
    assert.ok(cannotStart(await shell('node -e 0', { cwd: path.join(ROOT, 'no-such-dir-t0134') })), 'a missing working directory');
    assert.equal(cannotStart({ code: 1, stderr: 'The system cannot find the path specified.\r\n' }), 'The system cannot find the path specified.');
    assert.equal(cannotStart({ code: 127, stderr: 'sh: 1: python3: not found' }), 'sh: 1: python3: not found');
    for (const out of [
      { code: 1, stdout: '> brand@ lint\n', stderr: "'biome' is not recognized as an internal or external command," },
      { code: 1, stderr: 'ENOENT: no such file or directory' },
      { code: 1, stderr: 'Error: x\nsh: 1: foo: not found' },
      { code: 1, stdout: 'not ok 1' },
      { code: -1, stderr: 'out of memory' },
    ])
      assert.equal(cannotStart(out), null, JSON.stringify(out));
  });

  it('publish pauses when GitHub cannot be reached, and returns a refused push to implement', async (t) => {
    const dir = temp(t);
    const attempt = (over, extra) => {
      const sys = {
        run: async (cmd, args) => {
          const key = cmd === 'git' ? (args.includes('push') ? 'push' : 'git') : args.slice(0, 2).join(' ');
          const normal = { git: { stdout: `${SHA}\n` }, 'pr list': { stdout: '' }, 'pr create': { stdout: 'https://github.com/o/r/pull/7\n' } };
          return { code: 0, stdout: '', stderr: '', ...normal[key], ...over[key] };
        },
        sleep: async () => {},
      };
      return publish(sys, { cwd: dir, recordDir: dir, branch: 'feat/t0-001-x', title: 't', body: 'b', ghEnv: {}, repo: 'o/r', ...extra });
    };
    const offline = await attempt({ push: { code: 128, stderr: "fatal: unable to access 'https://github.com/o/r/': Could not resolve host: github.com" } });
    assert.equal(offline.outcome, 'waiting');
    assert.match(offline.reason, /^machine problem: the push did not reach GitHub/);
    assert.equal((await attempt({ push: { code: 1, stderr: 'pre-push: pnpm typecheck failed' } })).outcome, 'fail');
    // FD-003: a hook that cannot run is the worktree's setup, not the change, and never costs a return
    const noPython = await attempt({ push: { code: 1, stderr: 'pre-push: python3 is not installed; the branch and documentation checks cannot run\nerror: failed to push some refs' } });
    assert.deepEqual([noPython.outcome, noPython.sha], ['waiting', SHA]);
    assert.match(noPython.reason, /^machine problem: the pre-push hook found no Python in the worktree; run the runner's setup/);
    // FD-012: Docker being down is the machine's, so the run pauses instead of going back to implement
    const noDocker = await attempt({ push: { code: 1, stderr: 'pre-push: Docker is not running, so CI cannot run locally (pnpm ci:local); start Docker Desktop, then push again.\nerror: failed to push some refs' } });
    assert.deepEqual([noDocker.outcome, noDocker.sha], ['waiting', SHA]);
    assert.match(noDocker.reason, /^machine problem: the pre-push hook needs Docker/);
    const hook = await attempt({ push: { code: 1, stderr: "not ok 3 - payment client retries when connection refused\nerror: failed to push some refs to 'https://github.com/o/r'" } });
    assert.equal(hook.outcome, 'fail', "a test's words in the pre-push hook's output are not git's");
    const reset = await attempt({ push: { code: 1, stderr: 'error: RPC failed; curl 55 Send failure: Connection was reset\nfatal: the remote end hung up unexpectedly' } });
    assert.equal(reset.outcome, 'waiting');
    const slow = await attempt({ 'run list': { stdout: '1\n' } }, { checksTimeoutMs: -1 });
    assert.deepEqual([slow.outcome, /did not finish in time/.test(slow.reason)], ['waiting', true]);
    const unopened = await attempt({ 'pr create': { code: 1, stdout: '', stderr: 'HTTP 502' } });
    assert.match(unopened.reason, /^machine problem: the pull request could not be opened: HTTP 502/);
    assert.equal((await attempt({ git: { stdout: '' } })).outcome, 'waiting', 'no worktree');
  });

  it('a branch that conflicts with main goes back to implement with the merge started, before the push and while the checks wait (FD-010 item 5)', async (t) => {
    const dir = temp(t);
    const stub = (over = {}) => ({
      calls: [],
      async run(cmd, args) {
        this.calls.push([cmd, ...args].join(' '));
        const key = cmd === 'git' ? args.find((a) => !a.startsWith('-') && !a.startsWith('credential.helper')) : args.slice(0, 2).join(' ');
        const normal = { 'rev-parse': { stdout: `${SHA}\n` }, 'pr list': { stdout: '' }, 'pr create': { stdout: 'https://github.com/o/r/pull/7\n' }, api: { stdout: '{"id":1,"name":"gates","status":"completed","conclusion":"success"}\n' } };
        return { code: 0, stdout: '', stderr: '', ...normal[key], ...normal[cmd === 'gh' ? args[0] : ''], ...over[key] };
      },
      sleep: async () => {},
    });
    const input = { cwd: dir, recordDir: dir, branch: 'feat/t0-001-x', title: 't', body: 'b', ghEnv: {}, repo: 'o/r' };

    const clean = stub();
    assert.equal((await publish(clean, input)).outcome, 'pass');
    assert.ok(clean.calls.some((c) => c.endsWith('fetch origin main')), 'main is fetched first, so the comparison is with the newest main');
    assert.ok(clean.calls.some((c) => c === 'git merge-tree --write-tree --name-only --no-messages origin/main HEAD'));
    assert.ok(!clean.calls.some((c) => c.startsWith('git merge --no-edit')), 'a branch that merges is left alone');

    const conflicting = stub({ 'merge-tree': { code: 1, stdout: 'abc123\nfactory/DECISIONS.md\ndocs/testing/gates/G-061.yaml\n' } });
    const back = await publish(conflicting, input);
    assert.deepEqual([back.outcome, back.kind, back.files], ['fail', 'conflict', ['factory/DECISIONS.md', 'docs/testing/gates/G-061.yaml']]);
    assert.match(back.reason, /conflicts with main in factory\/DECISIONS\.md, docs\/testing\/gates\/G-061\.yaml.*git commit to finish the merge.*Never rebase/s);
    assert.ok(conflicting.calls.includes('git merge --no-edit origin/main'), 'the runtime starts the merge, so the implementer only resolves it');
    assert.ok(!conflicting.calls.some((c) => c.includes(' push ')), 'a conflicting branch is not pushed: GitHub would run no CI on it');

    // GitHub's answer can lag a push: git says the head merges, so the wait goes on and the checks decide (FD-010)
    const lagging = stub({ 'pr view': { stdout: 'CONFLICTING\n' } });
    const passed = await publish(lagging, { ...input, checksTimeoutMs: 60000 });
    assert.deepEqual([passed.outcome, passed.pr], ['pass', 7], 'a stale CONFLICTING is not a conflict');
    assert.ok(!lagging.calls.some((c) => c.startsWith('git merge --no-edit')));

    // git refusing to start the merge (a local change in the way) leaves nothing to resolve: a machine problem (FD-010)
    const refused = stub({ 'merge-tree': { code: 1, stdout: 'abc\nnotes.md\n' }, merge: { code: 1, stderr: 'error: Your local changes to the following files would be overwritten by merge' } });
    const plainRun = refused.run.bind(refused);
    refused.run = async (cmd, args) => (cmd === 'git' && args.includes('MERGE_HEAD') ? { code: 1, stdout: '', stderr: '' } : plainRun(cmd, args));
    const notStarted = await conflictWithMain(refused, input);
    assert.equal(notStarted.outcome, 'waiting');
    assert.match(notStarted.reason, /^machine problem: the branch conflicts with main in notes\.md, and git could not start merging main into the worktree: error: Your local changes/);

    const broken = await conflictWithMain(stub({ 'merge-tree': { code: 128, stderr: 'fatal: not a valid object name origin/main' } }), input);
    assert.deepEqual([broken.outcome, /^machine problem: git merge-tree/.test(broken.reason)], ['waiting', true], 'git failing is not a conflict');
    const offline = await conflictWithMain(stub({ fetch: { code: 128, stderr: "fatal: unable to access 'https://github.com/o/r/': Could not resolve host" } }), input);
    assert.equal(offline.outcome, 'waiting');
    // any failed fetch would compare the branch with an old main; a lock another run held for a moment is tried again (FD-001 item 5)
    const denied = stub({ fetch: { code: 128, stderr: 'remote: Repository not found.' } });
    const stale = await conflictWithMain(denied, input);
    assert.deepEqual([stale.outcome, /^machine problem: main could not be fetched from GitHub: remote: Repository not found/.test(stale.reason)], ['waiting', true]);
    const fetches = (s) => s.calls.filter((c) => c.endsWith('fetch origin main')).length;
    assert.equal(fetches(denied), 1);
    const LOCKED = { code: 1, stdout: '', stderr: "error: cannot lock ref 'refs/remotes/origin/main': is at b but expected a" };
    const held = stub({ fetch: LOCKED });
    // the other run needs a moment to let go, so each new try waits first (FD-001 item 5)
    const waits = [];
    held.sleep = async (ms) => waits.push(ms);
    assert.deepEqual([(await conflictWithMain(held, input)).outcome, fetches(held)], ['waiting', 4]);
    assert.deepEqual(waits, [2000, 2000, 2000]);
    const envs = [];
    const spoken = stub();
    const speak = spoken.run.bind(spoken);
    spoken.run = async (cmd, args, options) => (args.includes('fetch') && envs.push(options.env), speak(cmd, args));
    await conflictWithMain(spoken, { ...input, ghEnv: { GH_TOKEN: 't' } });
    assert.deepEqual(envs, [{ GH_TOKEN: 't', LC_ALL: 'C' }], "git's words are matched, so they must be English");
    assert.equal((await conflictWithMain(stub({ fetch: { code: 1, stderr: undefined } }), input)).outcome, 'waiting', 'a failure with no message still pauses');
    const freed = stub();
    const free = freed.run.bind(freed);
    freed.run = async (cmd, args) => {
      const out = await free(cmd, args);
      return args.includes('fetch') && fetches(freed) === 1 ? LOCKED : out;
    };
    assert.deepEqual([await conflictWithMain(freed, input), fetches(freed)], [undefined, 2]);

    // main moved while the checks ran: GitHub marks the pull request conflicting and starts no CI on it (FD-010 item 5)
    let views = 0;
    const moved = stub({ 'pr view': { stdout: 'CONFLICTING\n' }, 'merge-tree': { code: 1, stdout: 'abc\nfactory/DECISIONS.md\n' } });
    const run = moved.run.bind(moved);
    let trees = 0;
    moved.run = async (cmd, args) => {
      if (cmd === 'gh' && args[1] === 'view') views += 1;
      if (cmd === 'git' && args[0] === 'merge-tree' && trees++ === 0) return { code: 0, stdout: 'abc\n', stderr: '' };
      return run(cmd, args);
    };
    const late = await publish(moved, { ...input, checksTimeoutMs: 60000 });
    assert.deepEqual([late.outcome, late.kind, late.pr, late.files], ['fail', 'conflict', 7, ['factory/DECISIONS.md']]);
    assert.equal(views, 1, 'the conflict ends the wait at once, not after the timeout');
    assert.match(moved.calls.find((c) => c.startsWith('gh pr view')), /^gh pr view 7 --repo o\/r --json mergeable/);
  });

  it('one run at a time holds a task, and a lock whose process is gone is replaced', (t) => {
    const dir = temp(t);
    const first = takeLock(dir, 'T0-001', { pid: 11, alive: () => true });
    assert.equal(first.problem, undefined);
    assert.match(takeLock(dir, 'T0-001', { pid: 12, alive: () => true }).problem, /a run of T0-001 is going already \(process 11, .*pnpm factory stop T0-001/);
    assert.equal(takeLock(dir, 'T0-002', { pid: 12, alive: () => true }).problem, undefined, 'another task is free');
    const second = takeLock(dir, 'T0-001', { pid: 12, alive: () => false });
    assert.equal(second.problem, undefined);
    assert.equal(readLock(dir, 'T0-001', () => true).pid, 12);
    second.release();
    assert.equal(readLock(dir, 'T0-001'), undefined);
    const third = takeLock(dir, 'T0-001', { pid: 13, alive: () => true });
    second.release();
    assert.equal(readLock(dir, 'T0-001', () => true).pid, 13);
    third.release();
    writeFileSync(path.join(dir, '.locks/T0-001.json'), '{half');
    assert.match(takeLock(dir, 'T0-001').problem, /process unknown/, 'an unreadable lock is taken to be live');
    assert.equal(processAlive(process.pid), true);
  });

  it('stop asks the running process and waits until it has let go', async (t) => {
    const dir = temp(t);
    assert.match((await askToStop(dir, 'T0-001')).message, /no run of T0-001 is going/);
    const lock = takeLock(dir, 'T0-001', { pid: 11, alive: () => true });
    let polls = 0;
    const result = await askToStop(dir, 'T0-001', { alive: () => true, sleep: async () => ((polls += 1), lock.stopAsked() && polls === 2 && lock.release()) });
    assert.deepEqual([result.stopped, polls], [true, 2]);
    const stuck = takeLock(dir, 'T0-001', { pid: 11, alive: () => true });
    assert.equal(stuck.stopAsked(), false, 'an earlier stop does not stop a later run');
    const refused = await askToStop(dir, 'T0-001', { alive: () => true, waitMs: 1000, sleep: async () => {} });
    assert.equal(refused.stopped, false);
    assert.match(refused.message, /has not stopped after 1 s; leave its worktree alone/);
    const gone = await askToStop(dir, 'T0-001', { alive: () => false });
    assert.deepEqual([gone.stopped, gone.stale], [true, true]);
  });

  it('stopping a live run from another process ends its agent, lets its work finish and frees the task', async (t) => {
    const dir = temp(t);
    const pidFile = path.join(dir, 'agent.pid');
    const agent = "require('node:fs').writeFileSync(process.argv[1], String(process.pid)); setInterval(() => {}, 1000)";
    const script = `
      import { holdLock } from './tools/factory/runtime/lock.mjs';
      import { run, StopRequested } from './tools/factory/runtime/processes.mjs';
      await holdLock(${JSON.stringify(dir)}, 'T0-001', () => console.log('let go'), () =>
        run(process.execPath, ['-e', ${JSON.stringify(agent)}, ${JSON.stringify(pidFile)}]).catch((e) => console.log(e instanceof StopRequested ? 'paused' : 'failed')));
    `;
    const factoryRun = spawn(process.execPath, ['--input-type=module', '-e', script], { cwd: ROOT });
    t.after(() => factoryRun.kill());
    let said = '';
    factoryRun.stdout.on('data', (d) => (said += d));
    factoryRun.stderr.on('data', (d) => (said += d));
    const ended = new Promise((resolve) => factoryRun.on('close', resolve));
    for (let i = 0; i < 100 && !(existsSync(pidFile) && readFileSync(pidFile, 'utf8')); i += 1) await new Promise((r) => setTimeout(r, 100));
    const pid = Number(readFileSync(pidFile, 'utf8'));
    assert.equal(readLock(dir, 'T0-001').pid, factoryRun.pid);
    assert.match(takeLock(dir, 'T0-001').problem, /going already/);
    assert.equal((await askToStop(dir, 'T0-001', { waitMs: 20000 })).stopped, true, said);
    assert.equal(await ended, 0, said);
    assert.equal(said, 'paused\nlet go\n');
    assert.equal(processAlive(pid), false);
    assert.equal(readLock(dir, 'T0-001'), undefined);
  });

  const script = (t, text) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', text], { cwd: ROOT });
    t.after(() => child.kill());
    const said = { text: '' };
    for (const out of [child.stdout, child.stderr]) out.on('data', (d) => (said.text += d));
    return { child, said, ended: new Promise((resolve) => child.on('close', resolve)) };
  };
  const until = async (ok) => {
    for (let i = 0; i < 100 && !ok(); i += 1) await new Promise((r) => setTimeout(r, 100));
    return ok();
  };
  const pidIn = async (file) => ((await until(() => existsSync(file) && readFileSync(file, 'utf8') !== '')) ? Number(readFileSync(file, 'utf8')) : assert.fail(`${file} was never written`));
  const parentOf = (after, options = '') => `const c = require('node:child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: ['ignore', 'inherit', 'inherit']${options} }); require('node:fs').writeFileSync(process.argv[1], String(c.pid)); ${after}`;

  it('a stop ends a command together with the processes it started, and starts nothing more', async (t) => {
    const pidFile = path.join(temp(t), 'grandchild.pid');
    const { said, ended } = script(t, `
      import { existsSync, readFileSync } from 'node:fs';
      import { run, sleep, stopAll } from './tools/factory/runtime/processes.mjs';
      const file = ${JSON.stringify(pidFile)};
      const outcome = (p) => p.then(() => 'finished', (e) => e.name);
      const running = outcome(run(process.execPath, ['-e', ${JSON.stringify(parentOf('setInterval(() => {}, 1000);'))}, file]));
      while (!(existsSync(file) && readFileSync(file, 'utf8'))) await sleep(50);
      stopAll();
      console.log([await running, await outcome(run(process.execPath, ['-e', '0'])), await outcome(sleep(60000))].join(' '));
    `);
    const pid = await pidIn(pidFile);
    assert.equal(await ended, 0, said.text);
    assert.equal(said.text, 'StopRequested StopRequested StopRequested\n');
    assert.ok(await until(() => !processAlive(pid)), 'the grandchild is gone too');
  });

  it('a command that ends but leaves a process holding its output neither hangs the run nor leaves that process', async (t) => {
    const dir = temp(t);
    const leaves = parentOf('c.unref(); process.exit(0);', process.platform === 'win32' ? ', detached: true' : '');
    const viaRun = await run(process.execPath, ['-e', leaves, path.join(dir, 'a.pid')]);
    const viaAgent = await runProcess({ command: [process.execPath], args: ['-e', leaves, path.join(dir, 'b.pid')], cwd: ROOT, env: process.env, input: '', timeoutMs: 60000 });
    assert.deepEqual([viaRun.code, viaAgent.code], [0, 0], "the command's own exit code stands");
    for (const name of ['a.pid', 'b.pid']) {
      const pid = await pidIn(path.join(dir, name));
      assert.ok(await until(() => !processAlive(pid)), name);
    }
  });

  it('a timeout ends a command and says so', async () => {
    const out = await run(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { timeoutMs: 300 });
    assert.equal(out.timedOut, true);
    assert.notEqual(out.code, 0);
  });

  it('a resumed run whose worktree is gone gets it back on its branch with its commits', async (t) => {
    const dir = temp(t);
    const git = (cwd, ...args) => {
      const out = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=', ...args], { cwd, encoding: 'utf8' });
      assert.equal(out.status, 0, `${args.join(' ')}: ${out.stderr}`);
      return out.stdout.trim();
    };
    const root = path.join(dir, 'repo');
    git(dir, 'init', '-q', '-b', 'main', root);
    git(root, 'commit', '-q', '--allow-empty', '-m', 'start');
    git(dir, 'clone', '-q', '--bare', root, path.join(dir, 'origin.git'));
    git(root, 'remote', 'add', 'origin', path.join(dir, 'origin.git'));
    const { runner: real } = loadFactory(ROOT);
    const runner = { ...real, setupCommands: [] };
    const task = { id: 'T0-001', title: 'New title' };
    const branch = 'feat/t0-001-old-title';
    const { dir: worktree } = await prepareWorktree(root, runner, { ...task, title: 'Old title' });
    git(worktree, 'commit', '-q', '--allow-empty', '-m', 'built');
    const built = git(worktree, 'rev-parse', 'HEAD');
    assert.match(git(root, 'worktree', 'list', '--porcelain'), /^locked pnpm factory run T0-001/m, 'git refuses to remove it under a live run');
    rmSync(worktree, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    assert.deepEqual(await prepareWorktree(root, runner, task, branch), { dir: worktree, branch });
    assert.equal(git(worktree, 'rev-parse', 'HEAD'), built);

    const other = { id: 'T0-002', title: 'Setup' };
    const setup = (line) => prepareWorktree(root, { ...runner, setupCommands: [line] }, other);
    await assert.rejects(setup('node -e "process.exit(1)"'), /setup .* failed/);
    await assert.rejects(setup('node -e "process.exit(1)"'), /setup .* failed/, 'the directory alone does not mean it is ready');
    // FD-003: the marker names the setup's hash, so a finished setup does not run again and a changed one does
    const once = 'node -e "require(\'fs\').mkdirSync(\'made-once\')"';
    await setup(once);
    assert.equal((await setup(once)).branch, 'feat/t0-002-setup', 'a finished setup does not run again');
    await assert.rejects(setup('node -e "process.exit(1)"'), /setup .* failed/, 'a changed setup runs in a worktree made before it');
    const plain = path.resolve(root, runner['x-local'].worktreeRoot, 'plain');
    mkdirSync(plain, { recursive: true });
    await assert.rejects(prepareWorktree(root, runner, task, undefined, { dirName: 'plain', branch: 'x' }), /cannot find the git directory of .*plain/, 'the marker is never written outside a git directory');
  });

  it('the commands use the lock: run refuses a task that is running or waits for an answer, and stop works from any checkout', async (t) => {
    const links = [];
    t.after(() => links.forEach((l) => unlinkSync(l)));
    const dir = temp(t);
    const main = path.join(dir, 'repo');
    for (const rel of ['tools', 'factory', '.github', 'package.json']) cpSync(path.join(ROOT, rel), path.join(main, rel), { recursive: true });
    const linkModules = (checkout) => links.push((symlinkSync(path.join(ROOT, 'node_modules'), path.join(checkout, 'node_modules'), 'junction'), path.join(checkout, 'node_modules')));
    const git = (...args) => assert.equal(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=', ...args], { cwd: main, encoding: 'utf8' }).status, 0, args.join(' '));
    git('init', '-q', '-b', 'main');
    git('add', '.');
    git('commit', '-q', '-m', 'start');
    const linked = path.join(dir, 'linked');
    git('worktree', 'add', '-q', '-b', 'other', linked);
    linkModules(main);
    linkModules(linked);
    const records = path.join(main, '.factory/runs');
    const { FACTORY_AGENT: _, ...session } = process.env;
    const factoryCommand = (checkout, ...args) => spawnSync(process.execPath, ['tools/factory/run.mjs', ...args], { cwd: checkout, encoding: 'utf8', env: session });
    for (const command of ['run', 'approve', 'revise']) {
      const launched = spawnSync(process.execPath, ['tools/factory/run.mjs', command, 'T0-901', 'x'], { cwd: main, encoding: 'utf8', env: { ...session, FACTORY_AGENT: '' } });
      assert.match(launched.stderr, /an agent that a script launched does not/, command);
      assert.equal(launched.status, 1, command);
    }

    const holder = script(t, `
      import { holdLock } from './tools/factory/runtime/lock.mjs';
      import { sleep } from './tools/factory/runtime/processes.mjs';
      await holdLock(${JSON.stringify(records)}, 'T0-901', () => {}, () => sleep(60000).catch((e) => console.log(e.name)));
    `);
    assert.ok(await until(() => readLock(records, 'T0-901')?.pid));
    const second = factoryCommand(main, 'run', 'T0-901');
    assert.match(second.stderr, /a run of T0-901 is going already/);
    assert.notEqual(second.status, 0);
    const stopped = factoryCommand(linked, 'stop', 'T0-901');
    assert.deepEqual([stopped.status, /the run of T0-901 stopped/.test(stopped.stdout)], [0, true], stopped.stdout + stopped.stderr);
    await holder.ended;
    assert.equal(holder.said.text, 'StopRequested\n');

    mkdirSync(path.join(records, 'T0-902'), { recursive: true });
    const resume = { stage: 'implement', gate: 'founder_answer: which limit?', step: 2, returns: 1 };
    writeFileSync(path.join(records, 'T0-902/run.json'), JSON.stringify({ runId: 'r', task: 'T0-902', steps: [{ step: 'final', stage: 'implement', outcome: 'waiting' }], resume }));
    assert.match(factoryCommand(main, 'run', 'T0-902').stderr, /waits for the founder's answer: pnpm factory revise T0-902 .*which limit\?/);

    mkdirSync(path.join(records, 'T0-903'), { recursive: true });
    writeFileSync(path.join(records, 'T0-903/plan.md'), 'the plan');
    writeFileSync(path.join(records, 'T0-903/run.json'), JSON.stringify({ runId: 'r', task: 'T0-903', steps: [{ step: 'final', stage: 'review', outcome: 'stopped', reason: 'return 4 exceeds loopLimit 3', at: '2026-12-30T10:48:00.000Z' }] }));
    assert.match(factoryCommand(main, 'approve', 'T0-903').stderr, /T0-903 waits for an answer, not an approval.*stopped at review: return 4 exceeds loopLimit 3/);
    assert.equal(factoryCommand(main, 'revise', 'T0-903', 'Go', 'on.').status, 0);
    const [decision] = JSON.parse(readFileSync(path.join(records, 'T0-903/founder-answers.json'), 'utf8'));
    assert.deepEqual([decision.note, existsSync(path.join(records, 'T0-903/founder-plan.json'))], ['Go on.', false], 'the decision is about the stop, not the plan');
  });

  it('the run record is on disk from the start and says where a killed run continues', async (t) => {
    const dir = path.join(temp(t), 'T0-001');
    const onDisk = () => readFileSync(path.join(dir, 'run.json'), 'utf8');
    const again = () => runStart({ task: { id: 'T0-001', status: 'planned' }, checkoutCurrent: true, priorRecord: onDisk(), worktreeExists: true, worktreeDir: 'wt', branch: 'b' });
    const { record, checkpoint, setBranch } = openRecord(dir, 'T0-001');
    assert.deepEqual(again(), { problems: [], resuming: true, archivePrior: false }, 'stopped during setup: its worktree is its own');
    setBranch('feat/t0-001-x');
    await record({ step: 'final', stage: 'implement', outcome: 'waiting', resume: { stage: 'implement', gate: 'founder_answer: q?' } });
    await record({ step: 2, stage: 'implement', outcome: 'pass' });
    await checkpoint({ stage: 'verify', gate: INTERRUPTED, step: 2, returns: 0 });
    assert.deepEqual([JSON.parse(onDisk()).resume.stage, JSON.parse(onDisk()).branch], ['verify', 'feat/t0-001-x']);
    assert.match(pendingSummary('T0-001', JSON.parse(onDisk())).line, /interrupted after implement \(to continue/);
    assert.equal(openRecord(dir, 'T0-001').state.steps.length, 2, 'opened again, it keeps its steps');
    await record({ step: 'final', stage: 'verify', outcome: 'stopped', reason: 'x' });
    assert.equal(JSON.parse(onDisk()).resume, undefined);
  });

  it('a question stays open until the founder answers that question', () => {
    const state = { resume: { stage: 'implement', gate: 'founder_answer: is it a false positive?' } };
    assert.equal(askedOfFounder(state), 'is it a false positive?');
    assert.equal(askedOfFounder({ resume: { stage: 'plan', gate: 'founder_plan' } }), undefined);
    const answers = [{ question: 'is it a false positive?', note: 'yes', at: '2026-12-17T10:00:00.000Z' }];
    const asked = (at) => ({ step: 'final', stage: 'implement', outcome: 'waiting', resume: state.resume, at });
    const unanswered = (steps, given = answers) => unansweredQuestion({ ...state, steps }, given);
    assert.equal(unanswered([asked('2026-12-17T09:00:00.000Z')], []), 'is it a false positive?');
    assert.equal(unanswered([asked('2026-12-17T09:00:00.000Z')]), undefined, 'answered after it was asked');
    assert.equal(unanswered([asked('2026-12-17T09:00:00.000Z'), asked('2026-12-17T11:00:00.000Z')]), 'is it a false positive?', 'asked again after the answer');
    assert.equal(unanswered([asked('2026-12-17T09:00:00.000Z'), { step: 2, stage: 'implement', outcome: 'pass', at: '2026-12-17T11:00:00.000Z' }]), 'is it a false positive?', 'an answer a finished step used settles nothing new');
    const paused = { step: 'final', stage: 'implement', outcome: 'waiting', resume: { stage: 'implement', gate: 'machine problem: x' }, at: '2026-12-17T11:00:00.000Z' };
    assert.equal(unanswered([asked('2026-12-17T09:00:00.000Z'), paused]), undefined, 'a pause for the machine uses no answer');
    assert.equal(unansweredQuestion({ resume: { stage: 'verify', gate: STOPPED } }, []), undefined);
  });

  it('a reviewer can run any check that needs only a checkout, by its id', () => {
    const yaml = readGates(ROOT);
    const gates = localGates(yaml);
    const ids = gates.map((g) => g.id);
    for (const g of verifyGates(yaml)) assert.ok(ids.includes(g.id), `${g.id} runs in verify`);
    for (const g of gates) assert.doesNotMatch(g.command, /\b(FILE|TITLE|NAME)\b|--staged/, g.id);
    assert.equal(pickGates(yaml, ['G-026']).gates[0].command, 'python3 -I tools/check_gates.py');
    assert.match(pickGates(yaml, ['G-026', 'rm']).problem, /^rm: not a gate/);
    const gate = (...args) => spawnSync(process.execPath, ['tools/factory/gate.mjs', ...args], { cwd: ROOT, encoding: 'utf8' });
    assert.match(gate().stdout, /^G-026 {2}python3 -I tools\/check_gates\.py$/m);
    const one = gate('G-026');
    assert.equal(one.status, 0, one.stdout + one.stderr);
    assert.match(one.stdout, /^G-026 .* exited 0$/m);
  });
});

describe('after a merged run the runtime removes its worktree and branches (T0-145)', () => {
  const setup = () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'factory-clean-'));
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 'agent@example.invalid');
    git('config', 'user.name', 'agent');
    git('config', 'commit.gpgsign', 'false');
    writeFileSync(path.join(root, 'a.md'), 'a\n');
    git('add', 'a.md');
    git('commit', '-q', '-m', 'first');
    const dir = path.join(root, 'wt');
    git('worktree', 'add', '-q', '-b', 'feat/t0-001-x', dir);
    git('worktree', 'lock', dir);
    const gh = [];
    const sys = (remote = { code: 0, stdout: '', stderr: '' }, onGitHub = { code: 0, stdout: git('rev-parse', 'main'), stderr: '' }) => ({
      async run(cmd, args, opts) {
        if (cmd === 'gh' && !args.includes('DELETE')) return onGitHub;
        if (cmd === 'gh') return gh.push({ args, env: opts.env }), remote;
        const out = spawnSync(cmd, args, { cwd: opts.cwd, encoding: 'utf8' });
        return { code: out.status, stdout: out.stdout, stderr: out.stderr };
      },
    });
    const where = { root, dir, branch: 'feat/t0-001-x', repo: 'o/r', ghEnv: { GH_TOKEN: 't' }, landed: [git('rev-parse', 'feat/t0-001-x').trim(), undefined] };
    return { root, dir, git, gh, sys, where, done: () => rmSync(root, { recursive: true, force: true }) };
  };

  it('removes the locked worktree, the local branch and the branch on GitHub', async () => {
    const t = setup();
    try {
      const result = await cleanUpAfterRun(t.sys(), 'end', t.where);
      assert.deepEqual(result, { removed: [`worktree ${t.dir}`, 'local branch feat/t0-001-x', 'remote branch feat/t0-001-x'], problems: [] });
      assert.equal(existsSync(t.dir), false);
      assert.equal(t.git('worktree', 'list', '--porcelain').split('\n').filter((l) => l.startsWith('worktree ')).length, 1, 'only the main checkout is left');
      assert.equal(t.git('branch', '--list', 'feat/t0-001-x'), '');
      assert.deepEqual(t.gh, [{ args: ['api', '-X', 'DELETE', 'repos/o/r/git/refs/heads/feat/t0-001-x'], env: { GH_TOKEN: 't' } }]);
    } finally {
      t.done();
    }
  });

  it('counts a branch GitHub already deleted as removed, and reports a step that fails without undoing the others', async () => {
    const gone = setup();
    try {
      const result = await cleanUpAfterRun(gone.sys({ code: 1, stdout: '', stderr: 'gh: Reference does not exist (HTTP 422)' }), 'end', gone.where);
      assert.deepEqual(result.problems, []);
    } finally {
      gone.done();
    }
    const t = setup();
    try {
      writeFileSync(path.join(t.dir, 'left.md'), 'not committed\n');
      const result = await cleanUpAfterRun(t.sys({ code: 1, stdout: '', stderr: 'HTTP 403: Resource not accessible' }), 'end', t.where);
      assert.equal(existsSync(path.join(t.dir, 'left.md')), true, 'uncommitted work is kept');
      assert.deepEqual(result.removed, []);
      assert.equal(result.problems.length, 3);
      assert.match(result.problems[0], /^the worktree .* was kept: .*; look at what is left in it, then run git worktree remove --force /);
      assert.match(result.problems[1], /^the local branch feat\/t0-001-x was kept: .*; delete it with git branch -D feat\/t0-001-x$/);
      assert.match(result.problems[2], /^the branch feat\/t0-001-x on GitHub was kept: HTTP 403: Resource not accessible; delete it with git push origin --delete feat\/t0-001-x$/);
    } finally {
      t.done();
    }
  });

  it('keeps the worktree and both branches while they hold a commit the merge did not', async () => {
    const commit = (t) => (execFileSync('git', ['commit', '-q', '--allow-empty', '-m', 'late'], { cwd: t.dir }), execFileSync('git', ['rev-parse', 'HEAD'], { cwd: t.dir, encoding: 'utf8' }).trim());
    const late = {
      'on the branch': commit,
      'on a detached head': (t) => (execFileSync('git', ['checkout', '-q', '--detach'], { cwd: t.dir }), commit(t)),
      'on the branch, with the worktree moved off it': (t) => {
        const sha = commit(t);
        execFileSync('git', ['checkout', '-q', '--detach', 'HEAD~1'], { cwd: t.dir });
        return sha;
      },
    };
    for (const [name, make] of Object.entries(late)) {
      const t = setup();
      try {
        const sha = make(t);
        const result = await cleanUpAfterRun(t.sys(), 'end', t.where);
        assert.deepEqual([result.removed, result.problems.length], [[], 1], name);
        assert.match(result.problems[0], new RegExp(`^nothing was removed: .* is at ${sha}, which holds commits that may not be merged; `), name);
        assert.equal(existsSync(t.dir), true, name);
        assert.match(t.git('branch', '--list', 'feat/t0-001-x'), /feat/, name);
        assert.deepEqual(t.gh, [], name);
        assert.doesNotMatch(t.git('worktree', 'list', '--porcelain'), /^locked/m, 'the founder can remove it by hand');
        // the commit is in what was merged after all (FD-001 item 5)
        assert.deepEqual((await cleanUpAfterRun(t.sys(), 'end', { ...t.where, landed: [t.where.landed[0], sha] })).problems, [], name);
      } finally {
        t.done();
      }
    }
    const t = setup();
    try {
      for (const landed of [undefined, [], [undefined], [SHA]]) assert.deepEqual((await cleanUpAfterRun(t.sys(), 'end', { ...t.where, landed })).removed, [], 'without a merged commit to compare with, nothing is known to be safe');
      const blind = t.sys();
      const plain = blind.run;
      blind.run = async (cmd, args, opts) => (args[0] === 'rev-parse' ? { code: 128, stdout: '', stderr: 'fatal: bad object' } : plain(cmd, args, opts));
      assert.match((await cleanUpAfterRun(blind, 'end', t.where)).problems[0], /^nothing was removed: git could not read where the worktree /);
      assert.equal(existsSync(t.dir), true);
    } finally {
      t.done();
    }
    const runtime = readFileSync(new URL('../../tools/factory/run.mjs', import.meta.url), 'utf8');
    assert.match(runtime, /cleanUpAfterRun\(sys, result\.status, \{[^\n]*landed: \[last\('merge'\)\?\.sha, last\('merge'\)\?\.mergedHead\]/);
  });

  it('keeps the branch on GitHub while it holds a commit the merge did not, and removes the rest', async () => {
    const answer = (stdout, code = 0, stderr = '') => ({ code, stdout, stderr });
    for (const [name, onGitHub, reason] of [
      ['pushed from another clone', answer(`${OTHER}\n`), new RegExp(`^the branch feat/t0-001-x on GitHub was kept: it is at ${OTHER}, which holds commits that may not be merged; `)],
      ['GitHub cannot be reached', answer('', 1, 'error connecting to api.github.com'), /^the branch feat\/t0-001-x on GitHub was kept: GitHub could not say where it is: error connecting/],
      ['no commit in the answer', answer('null\n'), /^the branch feat\/t0-001-x on GitHub was kept: GitHub could not say where it is/],
    ]) {
      const t = setup();
      try {
        const result = await cleanUpAfterRun(t.sys(undefined, onGitHub), 'end', t.where);
        assert.deepEqual(result.removed, [`worktree ${t.dir}`, 'local branch feat/t0-001-x'], name);
        assert.equal(result.problems.length, 1, name);
        assert.match(result.problems[0], reason, name);
        assert.deepEqual(t.gh, [], name);
      } finally {
        t.done();
      }
    }
    for (const [name, onGitHub, landed, deletes] of [
      ['already gone', answer('', 1, 'gh: Not Found (HTTP 404)'), [], 0],
      ['at the merged head, which this machine never fetched', answer(`${OTHER}\n`), [OTHER], 1],
    ]) {
      const t = setup();
      try {
        const result = await cleanUpAfterRun(t.sys(undefined, onGitHub), 'end', { ...t.where, landed: [...t.where.landed, ...landed] });
        assert.deepEqual([result.problems, result.removed.at(-1), t.gh.length], [[], 'remote branch feat/t0-001-x', deletes], name);
      } finally {
        t.done();
      }
    }
  });

  it('removes everything when what is left is an older commit of what was merged', async () => {
    const t = setup();
    try {
      t.git('commit', '-q', '--allow-empty', '-m', 'merged');
      const result = await cleanUpAfterRun(t.sys(undefined, { code: 0, stdout: t.git('rev-parse', 'feat/t0-001-x'), stderr: '' }), 'end', { ...t.where, landed: [t.git('rev-parse', 'main').trim()] });
      assert.deepEqual([result.removed.length, result.problems], [3, []]);
    } finally {
      t.done();
    }
  });

  it('a run that stopped or waits keeps its worktree and branches', async () => {
    for (const status of ['stopped', 'waiting']) {
      const t = setup();
      try {
        assert.equal(await cleanUpAfterRun(t.sys(), status, t.where), undefined);
        assert.equal(existsSync(t.dir), true, status);
        assert.match(t.git('branch', '--list', 'feat/t0-001-x'), /feat\/t0-001-x/);
        assert.deepEqual(t.gh, []);
      } finally {
        t.done();
      }
    }
  });
});

describe('a spike runs every stage, opens a draft pull request and is never merged (T0-162)', () => {
  it('T0-162: the factory takes task and spike ids, and nothing else', () => {
    for (const id of ['T0-027', 'TA-034', 'S-001']) assert.equal(isTaskId(id), true, id);
    for (const id of ['X-001', 's-001', 'S-01', 'S0-001', 'T0-27', undefined]) assert.equal(isTaskId(id), false, String(id));
  });

  it('T0-162: publish opens a spike pull request as a draft, and any other as ready', async (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-spike-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const created = async (extra) => {
      const calls = [];
      const sys = {
        run: async (cmd, args) => {
          calls.push(args);
          if (cmd === 'git' && !args.includes('push')) return { code: 0, stdout: `${SHA}\n`, stderr: '' };
          if (args[0] === 'pr' && args[1] === 'create') return { code: 0, stdout: 'https://github.com/o/r/pull/7\n', stderr: '' };
          return { code: 0, stdout: '', stderr: '' };
        },
        sleep: async () => {},
      };
      await publish(sys, { cwd: dir, recordDir: dir, branch: 'feat/s-001-x', title: 't', body: 'b', ghEnv: {}, repo: 'o/r', checksTimeoutMs: -1, ...extra });
      return calls.find((a) => a[0] === 'pr' && a[1] === 'create');
    };
    assert.ok((await created({ draft: true })).includes('--draft'));
    assert.ok(!(await created({})).includes('--draft'));
  });

  const ghStub = (head, prView, status = 'planned') => ({
    calls: [],
    async run(cmd, args) {
      this.calls.push([cmd, ...args].join(' '));
      if (cmd === 'git' && args[0] === 'show') return { code: 0, stdout: `status: ${status}\n`, stderr: '' };
      if (cmd === 'git' && args[0] === 'rev-parse') return { code: 0, stdout: `${head}\n`, stderr: '' };
      if (cmd === 'gh' && args[0] === 'pr' && args[1] === 'view') return { code: 0, stdout: JSON.stringify(prView), stderr: '' };
      return { code: 0, stdout: '', stderr: '' };
    },
    sleep: async () => {},
  });

  it('T0-162: the merge stage of a spike passes without merging, dispatching or commenting', async (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-spike-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const input = { cwd: dir, recordDir: dir, repo: 'o/r', ghEnv: {}, pr: 7, sha: SHA, branch: 'feat/s-001-x', verdicts: {}, runId: 'r', taskId: 'S-001', spike: true };
    const open = ghStub(SHA, { state: 'OPEN', isDraft: true, reviews: [] });
    const result = await merge(open, input);
    assert.deepEqual([result.outcome, result.spike, result.pr, result.mergeCommit], ['pass', true, 7, undefined]);
    assert.deepEqual(open.calls.filter((c) => /workflow run|pr comment|pr merge|graphql/.test(c)), []);
    assert.equal(JSON.parse(readFileSync(path.join(dir, 'merge.json'), 'utf8')).spike, true);
    const moved = await merge(ghStub(OTHER, { state: 'OPEN' }), input);
    assert.equal(moved.outcome, 'fail', 'a head that is not the reviewed commit still goes back');
    for (const taskStatus of ['done', 'retired']) {
      const over = await merge(ghStub(OTHER, { state: 'OPEN' }, taskStatus), { ...input, taskId: 'T0-162' });
      assert.deepEqual([over.outcome, over.reason.startsWith(`T0-162 is ${taskStatus} on main`)], ['waiting', true], 'a finished spike never goes back to implement');
    }
    const merged = await merge(ghStub(SHA, { state: 'MERGED', mergeCommit: { oid: OTHER } }), input);
    assert.deepEqual([merged.outcome, /must never be merged/.test(merged.reason)], ['waiting', true]);
  });

  it('T0-162: the merge stage of a spike waits on a closed pull request and pauses when GitHub cannot be read', async (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-spike-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const input = { cwd: dir, recordDir: dir, repo: 'o/r', ghEnv: {}, pr: 7, sha: SHA, branch: 'feat/s-001-x', verdicts: {}, runId: 'r', taskId: 'S-001', spike: true };
    const closed = await merge(ghStub(SHA, { state: 'CLOSED', reviews: [] }), input);
    assert.deepEqual([closed.outcome, /is closed/.test(closed.reason)], ['waiting', true]);
    const unreadable = ghStub(SHA, {});
    const view = unreadable.run.bind(unreadable);
    unreadable.run = async (cmd, args) => (cmd === 'gh' && args[1] === 'view' ? { code: 1, stdout: '', stderr: 'HTTP 502' } : view(cmd, args));
    const offline = await merge(unreadable, input);
    assert.deepEqual([offline.outcome, /^machine problem: /.test(offline.reason)], ['waiting', true]);
  });

  it('T0-162: a new run of a spike whose branch is still on GitHub is refused before any stage', () => {
    const task = { id: 'S-001', status: 'planned', kind: 'spike' };
    const start = (extra) => runStart({ task, checkoutCurrent: true, worktreeExists: false, worktreeDir: 'wt', branch: 'feat/s-001-x', ...extra });
    const refused = start({ remoteBranch: 'present' });
    assert.equal(refused.problems.length, 1);
    assert.match(refused.problems[0], /feat\/s-001-x is still on GitHub.*close the draft.*git push origin --delete feat\/s-001-x/);
    assert.match(start({ remoteBranch: 'unknown' }).problems[0], /could not check/);
    assert.deepEqual(start({ remoteBranch: 'absent' }).problems, []);
    const waiting = JSON.stringify({ runId: 'r', task: 'S-001', steps: [{ step: 'final', stage: 'plan', outcome: 'waiting' }], resume: { stage: 'plan', gate: 'founder_plan', step: 1, returns: 0 } });
    assert.deepEqual(start({ remoteBranch: 'present', priorRecord: waiting }).problems, [], 'a run that waits resumes on its own branch');
  });

  it('T0-162: the founder_merge gate never opens for a spike, which the founder does not merge', async () => {
    const s = ghStub(SHA, {});
    assert.deepEqual(await founderMergeGate(s, { cwd: '.', repo: 'o/r', ghEnv: {}, taskId: 'S-001', pr: 7, founders: ['f'], spike: true }), { opened: false });
    assert.deepEqual(s.calls, []);
  });

  it('T0-162: the handoff of a spike names its draft pull request and kept branch, not a merge', async (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-spike-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const result = await handoff(ghStub(SHA, {}), { cwd: dir, recordDir: dir, python: 'p', taskId: 'S-001', spike: { pr: 7, branch: 'feat/s-001-x' } });
    assert.equal(result.outcome, 'pass');
    const text = readFileSync(path.join(dir, 'handoff.md'), 'utf8');
    assert.match(text, /draft pull request #7/);
    assert.match(text, /feat\/s-001-x/);
    assert.doesNotMatch(text, /Merged as/);
  });

  it('T0-162: after a spike the runtime keeps its branch on GitHub and removes the rest', async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'factory-spike-clean-'));
    try {
      const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
      git('init', '-q', '-b', 'main');
      git('-c', 'user.email=agent@example.invalid', '-c', 'user.name=agent', '-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', 'first');
      const dir = path.join(root, 'wt');
      git('worktree', 'add', '-q', '-b', 'feat/s-001-x', dir);
      const gh = [];
      const sys = {
        async run(cmd, args, opts) {
          if (cmd === 'gh') return gh.push(args), { code: 0, stdout: '', stderr: '' };
          const out = spawnSync(cmd, args, { cwd: opts.cwd, encoding: 'utf8' });
          return { code: out.status, stdout: out.stdout, stderr: out.stderr };
        },
      };
      const result = await cleanUpAfterRun(sys, 'end', { root, dir, branch: 'feat/s-001-x', repo: 'o/r', ghEnv: {}, keepRemote: true, landed: [git('rev-parse', 'feat/s-001-x').trim()] });
      assert.deepEqual(result.removed, [`worktree ${dir}`, 'local branch feat/s-001-x']);
      assert.deepEqual(result.problems, []);
      assert.match(result.kept[0], /^remote branch feat\/s-001-x: /);
      assert.deepEqual(gh, [], 'nothing is deleted on GitHub');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('T0-162: a spike pull request says it is a draft that is never merged', () => {
    const task = { id: 'S-001', title: 'x', kind: 'spike' };
    assert.match(prBody({ task, plan: { summary: 's' }, verified: 3, builder: 'anthropic', reviewer: 'anthropic', reportOf: () => undefined }), /never merged/);
    assert.doesNotMatch(prBody({ task: { ...task, id: 'T0-001', kind: 'task' }, plan: { summary: 's' }, verified: 3, builder: 'anthropic', reviewer: 'anthropic', reportOf: () => undefined }), /never merged/);
  });
});

describe('FD-003: the inner loop, the founder pause, costs and the benchmark', () => {
  it('implement that leaves changes uncommitted goes back to implement, and a replay ends at verify', async () => {
    const { ports, calls } = stubPorts({ implement: [{ outcome: 'fail', reason: 'uncommitted changes remain:\n M x' }] });
    assert.equal((await runTask({ blueprint, task: { id: 'T0-000' }, ports })).status, 'end');
    assert.deepEqual(calls.slice(0, 3), ['plan', 'implement', 'implement']);

    const replay = stubPorts();
    const result = await runTask({ blueprint: benchBlueprint(blueprint), task: { id: 'T0-000' }, ports: replay.ports });
    assert.equal(result.status, 'end');
    assert.deepEqual(replay.calls, ['plan', 'implement', 'verify'], 'a replay never publishes, reviews or merges');
    assert.equal(blueprint.stages.verify.edges.find((e) => e.outcome === 'pass').to, 'audit-tests', 'the real blueprint is unchanged');
  });

  it("a resumed session's launch costs what the session's total rose by, since Claude Code reports the total so far", () => {
    const launch = (costUsd, sessionId) => ({ usage: { costUsd, ...(sessionId ? { sessionId } : {}) } });
    assert.deepEqual(ownCosts([launch(2, 'A'), launch(5, 'A'), launch(1, 'B'), launch(9, 'A'), launch(0.5)]), [2, 3, 1, 4, 0.5]);
    assert.deepEqual(ownCosts([launch(3, 'A'), launch(3, 'A')]), [3, 0]);
    assert.deepEqual(ownCosts([{ stage: 'end' }, launch(1, 'A')]), [0, 1], 'a step with no usage costs nothing');
    const resumed = pendingSummary('T0-005', { resume: { stage: 'implement' }, steps: [{ step: 1, stage: 'plan', usage: { costUsd: 1.5, sessionId: 'S' } }, { step: 2, stage: 'implement', usage: { costUsd: 4, sessionId: 'S' } }, { step: 'final', stage: 'implement', outcome: 'waiting', reason: 'waiting for the founder at founder_answer' }] });
    assert.match(resumed.line, /cost \$4\.00/);
  });

  it("two launches' usage add up as one step's, and one session's cost is its latest total", () => {
    const a = { costUsd: 2, turns: 3, durationMs: 100, sessionId: 'S', tokens: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 } };
    assert.deepEqual(addUsage(a, { costUsd: 5, turns: 1, durationMs: 50, sessionId: 'S' }), { costUsd: 5, turns: 4, durationMs: 150, sessionId: 'S', tokens: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 } });
    assert.equal(addUsage(a, { costUsd: 1, sessionId: 'T' }).costUsd, 3, 'two sessions add up');
    assert.equal(addUsage(undefined, a), a);
    assert.equal(addUsage(a, undefined), a);
  });

  it('the founder is told what implement was given when it commits nothing', () => {
    assert.equal(noCommitQuestion({ history: [] }), 'implement made no commit. Its final message (implement.md) says why. Answer with what to change, or that nothing needs to change.');
    assert.match(noCommitQuestion({ history: [{ stage: 'implement' }], lastFailure: { stage: 'review', reason: 'missing test' } }), /^implement made no new commit on a return\. The run came back from review: missing test\./);
  });

  it("verify reuses implement's checks only for the commit they ran on", () => {
    const history = [{ stage: 'implement', checked: { sha: SHA, gates: ['G-005'] } }];
    assert.deepEqual(checkedBefore(history, SHA), { outcome: 'pass', sha: SHA, gates: ['G-005'], reused: 'implement passed these checks on this commit' });
    assert.equal(checkedBefore(history, OTHER), undefined, 'a later commit is checked again');
    assert.equal(checkedBefore([...history, { stage: 'implement' }], SHA), undefined, 'only the latest attempt counts');
    assert.equal(checkedBefore([], SHA), undefined);
    assert.equal(checkedBefore(history, 'not-a-sha'), undefined);
  });

  it("a worktree's setup marker names the setup commands", () => {
    assert.match(setupMarker(['pnpm install']), /^factory-setup-[0-9a-f]{12}$/);
    assert.equal(setupMarker(['a', 'b']), setupMarker(['a', 'b']));
    assert.notEqual(setupMarker(['pnpm install']), setupMarker(['pnpm install', 'uv venv']), 'a new setup command runs in old worktrees');
  });

  it("a replay takes the task row from its merge, works on its own branch and needs a variant name", () => {
    const benchmark = 'tasks:\n  - id: T0-001\n    pr: 1\n    merged: m\n    base: b\n    why: w\n';
    const backlog = 'tasks:\n  - id: T0-001\n    title: Thing\n    status: done\n';
    const replay = benchRun(benchmark, parse(backlog).tasks, 'T0-001', 'opus-implement');
    assert.deepEqual([replay.task.status, replay.task.title, replay.branch, replay.dirName, replay.entry.base], ['planned', 'Thing', 'bench/t0-001-opus-implement', 'bench-t0-001-opus-implement', 'b']);
    assert.throws(() => benchRun(benchmark, parse(backlog).tasks, 'T0-001', 'Opus Implement'), /lowercase letters, digits and dashes/);
    assert.throws(() => benchRun(benchmark, parse(backlog).tasks, 'T0-001', undefined), /lowercase letters/);
    assert.throws(() => benchRun(benchmark, parse(backlog).tasks, 'T0-002', 'x'), /T0-002 is not in tools\/factory\/benchmark\.yaml/);
    assert.deepEqual(benchFlag(['--bench', 'x', 'note']), { variant: 'x', rest: ['note'] });
    assert.deepEqual(benchFlag(['a', 'b']), { variant: undefined, rest: ['a', 'b'] });
    assert.throws(() => benchFlag(['--bench']), /needs a variant name/);
  });
});
