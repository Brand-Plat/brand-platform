// FD-018: what makes a factory round shorter (factory/decisions/FD-018.md), proved on stub GitHubs and real git
// repositories. Nothing here uses the network or starts an agent.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { readGates } from '../../tools/catalogue.mjs';
import { followRun, outcomeRecord, resumeOnMovedHead } from '../../tools/factory/run.mjs';
import { INTERRUPTED } from '../../tools/factory/runtime/engine.mjs';
import { lessons, retrospective } from '../../tools/factory/runtime/retro.mjs';
import { conflictWithMain, inAllTests, publish, verify, verifyGates } from '../../tools/factory/runtime/stages.mjs';
import { STEPS } from '../../tools/test/run-tests.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHA = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const LOG = 'docs/testing/VERIFICATION_LOG.md';

const temp = (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-rounds-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  return dir;
};

describe('verify runs no test twice (FD-018)', () => {
  const gate = (id, command) => ({ id, when: ['pr'], status: 'exists', ci_job: 'docs-gate', command });
  const GATES = [gate('G-901', 'node --test tests/factory/x.test.mjs'), gate('G-902', 'pnpm test'), gate('G-903', 'pnpm test:coverage'), gate('G-904', 'pnpm factory:mutate'), gate('G-905', 'pnpm lint')];
  const verifyWith = async (t, gates, failing = {}) => {
    const dir = temp(t);
    mkdirSync(path.join(dir, 'docs/testing/gates'), { recursive: true });
    gates.forEach((g) => writeFileSync(path.join(dir, `docs/testing/gates/${g.id}.yaml`), stringify(g)));
    const ran = [];
    const sys = {
      run: async (_cmd, args) => ({ code: 0, stdout: args[0] === 'rev-parse' ? `${SHA}\n` : '', stderr: '' }),
      shell: async (line) => (ran.push(line), { code: failing[line] ?? 0, stdout: '', stderr: '' }),
    };
    const result = await verify(sys, { cwd: dir, recordDir: dir, python: 'py' });
    return { result, ran, recorded: JSON.parse(readFileSync(path.join(dir, 'verify.json'), 'utf8')).results };
  };

  it('runs the gates whose tests pnpm test runs only there, and records them with the gate that ran them', async (t) => {
    const { result, ran, recorded } = await verifyWith(t, GATES);

    assert.deepEqual(ran, ['pnpm test', 'pnpm factory:mutate --since origin/main', 'pnpm lint']);
    assert.deepEqual([result.outcome, recorded.length], ['pass', GATES.length], 'the judges still see every gate');
    assert.deepEqual(recorded.filter((r) => r.ranIn).map((r) => [r.id, r.code, r.ranIn]), [['G-901', 0, 'G-902'], ['G-903', 0, 'G-902']]);
    assert.ok(recorded.filter((r) => !r.ranIn).every((r) => Number.isInteger(r.seconds)), 'each command that ran says how long it took');
  });

  it('a failing test is reported once, as the gate that ran it', async (t) => {
    const { result, recorded } = await verifyWith(t, GATES, { 'pnpm test': 1 });

    assert.deepEqual([result.outcome, result.reason], ['fail', 'gates failed: G-902']);
    assert.equal(recorded.find((r) => r.id === 'G-901').code, 1, 'and its gate is not recorded as passed');
  });

  it('runs every gate by itself when no gate runs pnpm test', async (t) => {
    const { ran } = await verifyWith(t, GATES.filter((g) => g.id !== 'G-902'));

    assert.equal(ran.length, 4);
  });

  it('leaves out only commands that pnpm test really covers', () => {
    const [vitest, node] = STEPS;
    assert.ok(vitest.args.includes('--coverage'), 'pnpm test holds the coverage floors, so pnpm test:coverage may be left out');
    assert.deepEqual(node.args, ['--test', 'tests/**/!(stryker).test.mjs'], 'every node test but the Stryker proof');
    const covered = ['pnpm test:coverage', 'pnpm test -- errors', 'node --test tests/a/b.test.mjs tests/c.test.mjs'];
    assert.deepEqual(covered.filter((c) => !inAllTests(c)), []);
    const others = ['pnpm test', 'pnpm test:arch', 'node --test tests/test-stack/stryker.test.mjs', 'node --test tests/a.test.mjs tests/test-stack/stryker.test.mjs', 'node tests/a.test.mjs', 'node --test tools/a.test.mjs', 'node --test tests/a.test.mjs && pnpm lint', 'node --test'];
    assert.deepEqual(others.filter(inAllTests), []);
    const left = verifyGates(readGates(ROOT)).filter((g) => inAllTests(g.command)).map((g) => g.id);
    assert.ok(left.includes('G-034') && left.includes('G-070'), left.join());
  });
});

describe('a check that passed is not repeated while nothing it reads changes (FD-020)', () => {
  const MUTATE = 'pnpm factory:mutate --since origin/main';
  /** The commands of a round, given the text of the last round's verify.json; the head is OTHER (FD-020) */
  const roundAfter = async (t, before, { code = 0, heads = [OTHER] } = {}) => {
    const dir = temp(t);
    mkdirSync(path.join(dir, 'docs/testing/gates'), { recursive: true });
    const gates = [['G-904', 'pnpm factory:mutate'], ['G-905', 'pnpm lint']];
    for (const [id, command] of gates) writeFileSync(path.join(dir, `docs/testing/gates/${id}.yaml`), stringify({ id, when: ['pr'], status: 'exists', ci_job: 'docs-gate', command }));
    if (before !== undefined) writeFileSync(path.join(dir, 'verify.json'), before);
    const ran = [];
    let asked = 0;
    const sys = {
      run: async (_cmd, args) => ({ code: 0, stdout: args[0] === 'rev-parse' ? `${heads[Math.min(asked++, heads.length - 1)]}\n` : '', stderr: '' }),
      shell: async (line) => (ran.push(line), { code: line.startsWith(MUTATE) ? code : 0, stdout: '', stderr: '' }),
    };
    await verify(sys, { cwd: dir, recordDir: dir, python: 'py' });
    return { ran, record: readFileSync(path.join(dir, 'verify.json'), 'utf8') };
  };
  const passedOn = (sha, code = 0, lint = 0) => JSON.stringify({ sha, results: [{ id: 'G-905', code: lint }, { id: 'G-904', code }] });

  it('is told the commit it last passed on, also when another gate failed there', async (t) => {
    assert.deepEqual((await roundAfter(t, passedOn(SHA))).ran, [`${MUTATE} --since ${SHA}`, 'pnpm lint']);
    assert.equal((await roundAfter(t, passedOn(SHA, 0, 1))).ran[0], `${MUTATE} --since ${SHA}`);
  });

  it('is compared with main alone after a failure, in a first round and when the record cannot be trusted', async (t) => {
    const others = [undefined, passedOn(SHA, 1), passedOn(SHA, null), passedOn('main; id'), passedOn(undefined), JSON.stringify({ sha: SHA, results: [] }), JSON.stringify({ sha: SHA }), '{"sha"', 'null'];
    for (const before of others) assert.deepEqual((await roundAfter(t, before)).ran, [MUTATE, 'pnpm lint'], before);
  });

  it('hands the commit of this round to the next one, and nothing when it failed', async (t) => {
    const passed = await roundAfter(t, passedOn(SHA));
    assert.equal((await roundAfter(t, passed.record)).ran[0], `${MUTATE} --since ${OTHER}`);
    const failed = await roundAfter(t, passedOn(SHA), { code: 1 });
    assert.equal((await roundAfter(t, failed.record)).ran[0], MUTATE);
  });

  it('is compared with main alone after a round during which the head moved or could not be read', async (t) => {
    for (const after of [SHA, '']) {
      const moved = await roundAfter(t, undefined, { heads: [OTHER, after] });
      assert.equal(JSON.parse(moved.record).movedTo, after || 'unreadable');
      assert.equal((await roundAfter(t, moved.record)).ran[0], MUTATE);
    }
  });
});

describe('a branch behind main (FD-018)', () => {
  const agent = { name: 'agent', email: 'agent@example.invalid' };
  /** Main and a branch that each change the files of a shared commit; real git, but a fetch that has nothing to do (FD-018 item 7). */
  const repository = (t, { shared, main, branch }) => {
    const dir = temp(t);
    const git = (...args) => {
      const out = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { cwd: dir, encoding: 'utf8' });
      return { code: out.status, stdout: out.stdout, stderr: out.stderr };
    };
    const commit = (files, message) => {
      Object.entries(files).forEach(([file, text]) => {
        mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
        writeFileSync(path.join(dir, file), text);
      });
      git('add', '-A');
      git('commit', '-q', '-m', message);
    };
    git('init', '-q', '-b', 'main');
    commit(shared, 'shared');
    git('checkout', '-q', '-b', 'work');
    commit(branch, 'branch');
    git('checkout', '-q', 'main');
    commit(main, 'main');
    git('update-ref', 'refs/remotes/origin/main', 'main');
    git('checkout', '-q', 'work');
    const sys = { run: async (_cmd, args) => (args.includes('fetch') ? { code: 0, stdout: '', stderr: '' } : git(...args)), sleep: async () => {} };
    return { dir, git, conflict: (identity) => conflictWithMain(sys, { cwd: dir, ghEnv: {}, sha: SHA, identity }) };
  };
  const entries = { shared: { [LOG]: '# Log\n\n- first\n' }, main: { [LOG]: '# Log\n\n- first\n- from main\n' }, branch: { [LOG]: '# Log\n\n- first\n- from the branch\n' } };

  it('gets both sides of the verification log merged by the runtime, as the agent account', async (t) => {
    const { dir, git, conflict } = repository(t, entries);

    const result = await conflict(agent);

    assert.deepEqual([result.outcome, result.kind, result.sha], ['fail', 'behind', git('rev-parse', 'HEAD').stdout.trim()]);
    assert.equal(readFileSync(path.join(dir, LOG), 'utf8'), '# Log\n\n- first\n- from main\n- from the branch\n');
    assert.equal(git('log', '-1', '--format=%an %ae %P').stdout.trim().split(' ').length, 4, 'a merge commit with two parents');
    assert.match(git('log', '-1', '--format=%an').stdout, /^agent$/m);
    assert.equal(git('status', '--porcelain').stdout, '');
    assert.equal(git('merge-base', '--is-ancestor', 'origin/main', 'HEAD').code, 0);
  });

  it('is left to implement when another file conflicts too, or a side rewrote an entry', async (t) => {
    const another = repository(t, { shared: { ...entries.shared, 'z.md': 'x\n' }, main: { ...entries.main, 'z.md': 'main\n' }, branch: { ...entries.branch, 'z.md': 'branch\n' } });
    const both = await another.conflict(agent);
    assert.deepEqual([both.kind, both.files], ['conflict', [LOG, 'z.md']]);

    const rewritten = repository(t, { ...entries, main: { [LOG]: '# Log\n\n- first, corrected\n' } });
    assert.equal((await rewritten.conflict(agent)).kind, 'conflict');
    assert.match(readFileSync(path.join(rewritten.dir, LOG), 'utf8'), /<<<<<<</, 'the conflict is there for the builder to resolve');
  });

  it('is finished on the next try when a hook refused the merge commit, or the run was killed before it', async (t) => {
    const { dir, git, conflict } = repository(t, entries);
    const hook = path.join(dir, '.git/hooks/pre-commit');
    mkdirSync(path.dirname(hook), { recursive: true });
    writeFileSync(hook, '#!/bin/sh\necho "the hook says no" >&2\nexit 1\n', { mode: 0o755 });

    const refused = await conflict(agent);

    assert.deepEqual([refused.outcome, refused.kind], ['fail', 'conflict'], 'the builder gets it; the machine is not at fault');
    assert.match(refused.reason, /git refused the merge commit.*the hook says no/s);
    rmSync(hook);
    assert.equal((await conflict(agent)).kind, 'behind');
    assert.equal(readFileSync(path.join(dir, LOG), 'utf8'), '# Log\n\n- first\n- from main\n- from the branch\n');
    assert.equal(git('status', '--porcelain').stdout, '');
  });

  it('is dealt with by verify before any gate runs, and the gates run on the merge', async (t) => {
    const { dir, git } = repository(t, entries);
    mkdirSync(path.join(dir, 'docs/testing/gates'), { recursive: true });
    writeFileSync(path.join(dir, 'docs/testing/gates/G-901.yaml'), stringify({ id: 'G-901', when: ['pr'], status: 'exists', ci_job: 'docs-gate', command: 'one' }));
    git('add', '-A');
    git('commit', '-q', '-m', 'a gate');
    const seen = [];
    const sys = { run: async (_cmd, args) => (args.includes('fetch') ? { code: 0, stdout: '', stderr: '' } : git(...args)), shell: async () => (seen.push(git('rev-parse', 'HEAD').stdout.trim()), { code: 0, stdout: '', stderr: '' }), sleep: async () => {} };
    const recordDir = temp(t);
    const before = git('rev-parse', 'HEAD').stdout.trim();

    const result = await verify(sys, { cwd: dir, recordDir, python: 'py', main: { ghEnv: {}, identity: agent } });

    assert.equal(result.outcome, 'pass');
    assert.notEqual(result.sha, before);
    assert.deepEqual(seen, [result.sha]);
  });
});

describe('the pull request text local CI judges (FD-018)', () => {
  it('is the one publish is about to send, because no pull request has it yet', async (t) => {
    const dir = temp(t);
    let push;
    const answers = { 'rev-parse': `${SHA}\n`, create: 'https://github.com/o/r/pull/7\n', api: '{"id":1,"name":"gates","status":"completed","conclusion":"success"}\n' };
    const sys = {
      run: async (_cmd, args, options) => {
        push = args.includes('push') ? options.env : push;
        return { code: 0, stdout: answers[args.find((a) => a in answers)] ?? '', stderr: '' };
      },
      sleep: async () => {},
    };

    await publish(sys, { cwd: dir, recordDir: dir, branch: 'feat/t0-001-x', title: 'feat(x): y', body: 'b\n\nTask: T0-001\n', ghEnv: { GH_TOKEN: 't' }, repo: 'o/r', checksTimeoutMs: -1 });

    assert.equal(push.GH_TOKEN, 't');
    assert.deepEqual(JSON.parse(readFileSync(push.CI_LOCAL_PR_TEXT, 'utf8')), { title: 'feat(x): y', body: 'b\n\nTask: T0-001\n' });
  });
});

describe('a paused run whose branch someone moved (FD-018)', () => {
  const state = (stage, steps = [{ step: 5, stage: 'verify', sha: SHA }]) => ({ steps: [...steps, { step: 'final', stage, outcome: 'waiting' }], resume: { stage, gate: 'machine problem: x', step: 5, returns: 1, pending: { outcome: 'pass' } } });
  const at = (sha, status = '') => ({ head: async () => sha, status: async () => status });

  it('goes back to verify, keeping its returns, when it would have judged or pushed the new commit unchecked', async () => {
    assert.deepEqual(await resumeOnMovedHead({ state: state('publish'), git: at(OTHER) }), { stage: 'verify', gate: INTERRUPTED, step: 5, returns: 1 });
    assert.equal((await resumeOnMovedHead({ state: state('review'), git: at(OTHER) })).stage, 'verify');
  });

  it('is refused while the worktree holds uncommitted changes, which no commit names', async () => {
    await assert.rejects(resumeOnMovedHead({ state: state('publish'), git: at(OTHER, ' M a.md\n') }), /uncommitted changes; commit or undo them first:\n M a\.md/);
  });

  it('goes on where it was when nothing moved, or the stage compares or makes commits itself', async () => {
    assert.equal(await resumeOnMovedHead({ state: state('publish'), git: at(SHA) }), undefined);
    assert.equal(await resumeOnMovedHead({ state: state('implement'), git: at(OTHER) }), undefined);
    assert.equal(await resumeOnMovedHead({ state: state('merge'), git: at(OTHER) }), undefined);
    assert.equal(await resumeOnMovedHead({ state: { steps: [] }, git: at(OTHER) }), undefined, 'a new run');
  });
});

describe('pnpm factory wait (FD-018)', () => {
  /** Each pause moves to the next moment: the lines the log holds then, and whether a process runs the task (FD-018 item 9). */
  const follow = async (moments) => {
    const printed = [];
    let i = 0;
    const now = () => moments[Math.min(i, moments.length - 1)];
    await followRun({ lines: () => now().lines, live: () => now().live, print: (line) => printed.push(line), pause: async () => void (i += 1), now: () => i * 1000, graceMs: 3000 });
    return { printed, moments: i };
  };

  it('prints only what is new, and ends with the last lines once no process runs the task', async () => {
    const { printed } = await follow([{ lines: ['old'], live: true }, { lines: ['old', 'verify pass'], live: true }, { lines: ['old', 'verify pass', 'waiting'], live: false }]);

    assert.deepEqual(printed, ['verify pass', 'waiting']);
  });

  it('gives a run that has just been started time to take its lock, and shows the log of a new run from its start', async () => {
    const { printed } = await follow([{ lines: ['a', 'b'], live: false }, { lines: ['plan pass'], live: true }, { lines: ['plan pass'], live: false }]);

    assert.deepEqual(printed, ['plan pass']);
  });

  it('ends by itself when nothing ever runs', async () => {
    assert.equal((await follow([{ lines: [], live: false }])).moments, 3);
  });
});

describe('what a run teaches the factory (FD-018)', () => {
  const minute = 60000;
  const at = (min) => new Date(Date.UTC(2026, 11, 30, 0, min)).toISOString();
  const RUN = {
    task: 'T0-001',
    runId: 'r1',
    steps: [
      { step: 1, stage: 'plan', outcome: 'revise', byFounder: true, reason: 'founder_plan: split it', at: at(10), elapsedMs: 10 * minute, usage: { costUsd: 1, durationMs: 9 * minute, sessionId: 'P' } },
      { step: 'final', stage: 'implement', outcome: 'waiting', reason: 'waiting for the founder at founder_answer: which?', at: at(20), elapsedMs: 10 * minute },
      { step: 2, stage: 'implement', outcome: 'pass', at: at(110), elapsedMs: 30 * minute, checksMs: 20 * minute, innerFixes: ['gates failed: G-030'], usage: { costUsd: 2, durationMs: 8 * minute, sessionId: 'I' } },
      { step: 3, stage: 'verify', outcome: 'pass', at: at(111), elapsedMs: minute },
      { step: 4, stage: 'review', outcome: 'fail', verdict: 'CHANGES REQUESTED', reason: 'a label', at: at(121), elapsedMs: 10 * minute, usage: { costUsd: 3, durationMs: 9 * minute, sessionId: 'R' } },
      { step: 'final', stage: 'review', outcome: 'stopped', reason: 'return 4 exceeds loopLimit 3', at: at(121) },
    ],
  };

  it('says where the time and the money went, and what sent work back', () => {
    const l = lessons(RUN, { results: [{ id: 'G-030', command: 'pnpm test', seconds: 340 }, { id: 'G-005', command: 'x', seconds: 0 }] });

    assert.deepEqual(Object.values(l.time).map((ms) => ms / minute), [17, 10, 21, 0, 60, 0]);
    assert.deepEqual(l.cost, { build: 3, judge: 3 });
    assert.deepEqual(l.returns, ['plan (step 1), asked by the founder: founder_plan: split it', 'review (step 4): a label']);
    assert.deepEqual(l.fixes, ['step 2: gates failed: G-030']);
    assert.deepEqual(l.stops.length, 2);
    assert.deepEqual(l.slowest, ['G-030 (pnpm test): 340 s']);
  });

  it('is written for a run that recorded nothing yet too', () => {
    const text = retrospective({ task: 'T0-002', runId: 'r2', steps: [] }, undefined);

    assert.match(text, /^# Retrospective: T0-002, run r2/);
    assert.match(text, /## What sent work back\n\nNothing\./);
  });

  it('gives the grader of the outcome what each step decided, without the logs behind it', () => {
    const graded = JSON.parse(outcomeRecord({ ...RUN, steps: [{ ...RUN.steps[4], log: 'x'.repeat(9000), panel: [{}], session: { id: 'S' }, resume: {} }] }));

    assert.deepEqual(graded.steps, [{ step: 4, stage: 'review', outcome: 'fail', verdict: 'CHANGES REQUESTED', reason: 'a label', at: at(121), elapsedMs: 10 * minute }]);
    assert.equal(graded.task, 'T0-001');
  });
});
