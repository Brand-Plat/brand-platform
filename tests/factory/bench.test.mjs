// tools/factory/bench.mjs: the factory's benchmark (factory/DECISIONS.md, FD-003)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { agentText, checkBenchmark, compareReplays, formatComparison, isTestFile, readReplays, scoreReplay } from '../../tools/factory/bench.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const temp = (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'bench-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  return dir;
};

describe('the benchmark', () => {
  it('the checked-in set is ten tasks whose commits are the merges they name', () => {
    const git = (args) => {
      const out = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
      if (out.status !== 0) throw new Error(out.stderr);
      return out.stdout;
    };
    const entries = checkBenchmark(readFileSync(path.join(ROOT, 'tools/factory/benchmark.yaml'), 'utf8'), git);
    assert.equal(entries.length, 10);
    assert.deepEqual(entries.flatMap((e) => e.problems), []);
  });

  it('a wrong entry is named with what is wrong', () => {
    const git = (args) => {
      if (args[0] === 'rev-parse') return 'p\n';
      if (args[0] === 'log') return 'feat: x (#9)\n';
      return 'tasks:\n  - id: T0-001\n';
    };
    const text = 'tasks:\n  - { id: T0-001, pr: 9, merged: m, base: q, why: w }\n  - { id: T0-001, pr: 8, merged: m, base: p }\n';
    const [first, second] = checkBenchmark(text, git);
    assert.deepEqual(first.problems, ['T0-001: base is not the first parent of merged']);
    assert.deepEqual(second.problems, ['T0-001 is listed twice', 'T0-001: why is missing', 'T0-001: merged is not the squash merge of #8']);
  });

  it('test files are found by the repository conventions', () => {
    for (const f of ['tests/factory/x.test.mjs', 'apps/web/src/a.test.tsx', 'tools/test_check_commit.py', 'packages/x/__tests__/a.ts', 'tests/e2e/a.spec.ts']) assert.ok(isTestFile(f), f);
    for (const f of ['tools/factory/run.mjs', 'docs/testing/x.md', 'contest/a.ts']) assert.ok(!isTestFile(f), f);
  });

  it('replays compare by variant: verified, correct of scored, cost, cost per correct, agent time and returns', (t) => {
    const runs = path.join(temp(t), 'runs');
    const put = (name, record, correctness) => {
      mkdirSync(path.join(runs, '.bench', name), { recursive: true });
      writeFileSync(path.join(runs, '.bench', name, 'run.json'), JSON.stringify(record));
      if (correctness) writeFileSync(path.join(runs, '.bench', name, 'correctness.json'), JSON.stringify(correctness));
    };
    const usage = (costUsd, sessionId, durationMs = 60000) => ({ costUsd, sessionId, durationMs });
    put('T0-001-base', { task: 'T0-001', bench: { variant: 'base' }, steps: [{ stage: 'plan', outcome: 'pass', usage: usage(2, 'S') }, { stage: 'implement', outcome: 'pass', usage: usage(5, 'S') }, { stage: 'verify', outcome: 'pass' }, { stage: 'end', outcome: 'pass' }] }, { outcome: 'pass' });
    put('T0-002-base', { task: 'T0-002', bench: { variant: 'base' }, steps: [{ stage: 'implement', outcome: 'pass', usage: usage(3, 'T') }, { stage: 'verify', outcome: 'fail' }, { step: 'final', stage: 'implement', outcome: 'stopped' }] });
    put('T0-001-lean', { task: 'T0-001', bench: { variant: 'lean' }, steps: [{ stage: 'implement', outcome: 'pass', usage: usage(1, 'U') }, { stage: 'end', outcome: 'pass' }] }, { outcome: 'fail' });
    mkdirSync(path.join(runs, '.bench', 'empty'));
    const rows = compareReplays(readReplays(runs));
    const base = rows.find((r) => r.variant === 'base');
    assert.deepEqual([base.replays, base.verified, base.scored, base.correct, base.costUsd, base.costPerCorrect, base.returns, base.tasks], [2, 1, 1, 1, 8, 8, 1, ['T0-001', 'T0-002']]);
    const lean = rows.find((r) => r.variant === 'lean');
    assert.deepEqual([lean.correct, lean.scored, lean.costPerCorrect], [0, 1, null]);
    const text = formatComparison(rows);
    assert.match(text, /^base \| 2 \| 1 \| 1\/1 \| \$8\.00 \| \$8\.00 \| 2m \| 1$/m);
    assert.match(text, /^lean \| 1 \| 1 \| 0\/1 \| \$1\.00 \| n\/a/m);
    assert.match(formatComparison([]), /^no replays yet/);
    assert.deepEqual(readReplays(path.join(runs, 'missing')), []);
  });

  it("agent-facing text is listed largest first", () => {
    const files = agentText(ROOT);
    assert.ok(files.some((f) => f.file === 'AGENTS.md'));
    assert.ok(files.some((f) => f.file.startsWith('.claude/skills/')));
    assert.ok(files.every((f, i) => i === 0 || files[i - 1].bytes >= f.bytes));
  });

  it("a replay is scored with the merge's own tests, and its worktree is left as it was", async (t) => {
    const dir = temp(t);
    const git = (...args) => {
      const out = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=', ...args], { cwd: dir, encoding: 'utf8' });
      assert.equal(out.status, 0, out.stderr);
      return out.stdout.trim();
    };
    git('init', '-q', '-b', 'main');
    writeFileSync(path.join(dir, 'a.txt'), 'a');
    mkdirSync(path.join(dir, 'tests'));
    writeFileSync(path.join(dir, 'tests', 'old.test.mjs'), 'old');
    mkdirSync(path.join(dir, 'docs/testing'), { recursive: true });
    writeFileSync(path.join(dir, 'docs/testing/quality-gates.yaml'), 'gates:\n  - { id: G-1, when: [pr], status: exists, ci_job: tools-gate, command: node --test }\n');
    git('add', '.');
    git('commit', '-q', '-m', 'base');
    const base = git('rev-parse', 'HEAD');
    writeFileSync(path.join(dir, 'tests', 'old.test.mjs'), 'merged version');
    writeFileSync(path.join(dir, 'tests', 'new.test.mjs'), 'new');
    writeFileSync(path.join(dir, 'b.txt'), 'b');
    git('add', '.');
    git('commit', '-q', '-m', 'merged');
    const merged = git('rev-parse', 'HEAD');
    git('checkout', '-q', '-b', 'replay', base);
    writeFileSync(path.join(dir, 'c.txt'), 'replay');
    git('add', '.');
    git('commit', '-q', '-m', 'replay');
    const recordDir = path.join(temp(t), 'record');
    mkdirSync(recordDir);
    const seen = [];
    // verify's own command runner, stubbed after the git calls: it records what the tests read when the gates ran
    const sys = {
      run: async (cmd, args, opts) => {
        if (cmd === 'git') {
          const out = spawnSync('git', args, { cwd: opts.cwd, encoding: 'utf8' });
          return { code: out.status, stdout: out.stdout, stderr: out.stderr };
        }
        return { code: 0, stdout: '', stderr: '' };
      },
      shell: async () => {
        seen.push(readFileSync(path.join(dir, 'tests', 'old.test.mjs'), 'utf8'), existsSync(path.join(dir, 'tests', 'new.test.mjs')));
        return { code: 0, stdout: '', stderr: '' };
      },
      sleep: async () => {},
    };
    const result = await scoreReplay(sys, { dir, recordDir, entry: { base, merged }, python: undefined });
    assert.equal(result.outcome, 'pass');
    assert.deepEqual(result.tests.sort(), ['tests/new.test.mjs', 'tests/old.test.mjs']);
    assert.equal(JSON.parse(readFileSync(path.join(recordDir, 'correctness.json'), 'utf8')).sha, git('rev-parse', 'HEAD'));
    assert.deepEqual(seen, ['merged version', true], 'the gate ran with the merge tests in place');
    assert.equal(git('status', '--porcelain'), '', 'the worktree is back to the replay commit');
    assert.equal(readFileSync(path.join(dir, 'tests', 'old.test.mjs'), 'utf8'), 'old');
    assert.ok(!existsSync(path.join(dir, 'tests', 'new.test.mjs')), "a test the replay did not have is removed again");
    // a failing gate is a wrong replay, and the worktree is still put back
    const failing = { ...sys, shell: async () => ({ code: 1, stdout: 'not ok 1', stderr: '' }) };
    const wrong = await scoreReplay(failing, { dir, recordDir, entry: { base, merged } });
    assert.deepEqual([wrong.outcome, wrong.reason], ['fail', 'gates failed: G-1']);
    assert.equal(git('status', '--porcelain'), '');
    writeFileSync(path.join(dir, 'c.txt'), 'dirty');
    await assert.rejects(scoreReplay(sys, { dir, recordDir, entry: { base, merged } }), /has uncommitted changes; score a replay that ended/);
  });
});
