// Weekly gardening (factory/DECISIONS.md FD-004)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { findingLines, gardenPrompt, gardenReport, projectFolder, proseFiles, recordSkillEvals, reportText, usageOf } from '../../tools/factory/garden.mjs';
import { driftIn } from '../../tools/skill-evals.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const use = (name, input) => JSON.stringify({ message: { content: [{ type: 'tool_use', name, input }] } });

describe('gardening', () => {
  it('counts the skills a session loaded and the files it read inside its own worktree', () => {
    const wt = 'C:\\w\\t0-001';
    const lines = [
      use('Skill', { skill: 'unit-test-design' }),
      use('Skill', { skill: 'unit-test-design' }),
      use('Read', { file_path: 'C:\\w\\t0-001\\AGENTS.md' }),
      use('Read', { file_path: 'c:/w/t0-001/factory/stages/plan.md' }),
      use('Read', { file_path: 'C:\\w\\t0-0010\\AGENTS.md' }),
      use('Read', { file_path: 'C:\\elsewhere\\AGENTS.md' }),
      '{not json "tool_use"',
      JSON.stringify({ message: { content: 'text only' } }),
    ];
    const u = usageOf(lines, wt);
    assert.deepEqual([...u.skills], [['unit-test-design', 2]]);
    assert.deepEqual([...u.reads], [['AGENTS.md', 1], ['factory/stages/plan.md', 1]], 'a sibling worktree sharing the prefix is not this one');
  });

  it('names Claude Code\'s transcript folder the way Claude Code does', () => {
    assert.equal(projectFolder('C:\\Users\\u\\brand-platform-worktrees\\s-001'), 'C--Users-u-brand-platform-worktrees-s-001');
  });

  it('a skill no session loaded is listed; one loaded is not; files count by reads', () => {
    const prose = [{ path: '.claude/skills/a/SKILL.md', bytes: 10 }, { path: '.claude/skills/b/SKILL.md', bytes: 5 }, { path: 'AGENTS.md', bytes: 7 }];
    const usage = [{ skills: new Map([['a', 1]]), reads: new Map([['AGENTS.md', 3]]) }];
    const r = gardenReport({ prose, usage, findings: [], sessions: 1, days: 7 });
    assert.deepEqual(r.neverUsed, ['.claude/skills/b/SKILL.md']);
    assert.deepEqual(r.prose.map((p) => p.used), [1, 0, 3]);
    assert.equal(r.totalBytes, 22);
  });

  it('lists the trigger cases main does no better on, so a model change is gardened, not forgotten (FD-011)', () => {
    const failing = { runs: 13, passes: 0, got: ['none'] };
    const record = { cases: { 'it-3': { ...failing, base: { runs: 10, passes: 1, got: ['none'] } }, 'qd-2': { ...failing, base: { runs: 10, passes: 10, got: ['query-design'] } }, 'ut-1': { runs: 3, passes: 3, got: ['unit-test-design'] } } };
    const r = gardenReport({ prose: [], usage: [], findings: [], sessions: 0, days: 7, drift: driftIn(record) });
    assert.deepEqual(r.drift, ['it-3'], 'a case only the branch fails is the change\'s, not drift');
    assert.match(reportText(r), /## Trigger cases main does no better on \(1\)\n\n- it-3: reword the description/);
  });

  it('keeps finding lines that cite a file and line, without verdicts or list marks', () => {
    assert.deepEqual(findingLines('Intro\n1. null deref at tools/a.mjs:12\n- tests/b.test.ts:4 asserts on a mock\nVERDICT: FAIL x.ts:1\nno citation here'), ['null deref at tools/a.mjs:12', 'tests/b.test.ts:4 asserts on a mock']);
  });

  it('the prompt carries the report and the limits a gardening run works within', () => {
    const r = gardenReport({ prose: proseFiles(ROOT), usage: [], findings: [], sessions: 0, days: 30 });
    const p = gardenPrompt(r);
    assert.match(p, /Task: FD-004/);
    assert.ok(p.includes('No platform code under apps/ or packages/'));
    assert.match(p, /Keep a security, privacy, money or migration rule until a check enforces it/);
    assert.match(p, /\| `AGENTS\.md` \| \d+ \| 0 \|/);
  });
});

describe('gardening and the trigger eval (FD-008)', () => {
  it('a gardening change to a description records the eval it needs and commits it; other changes run nothing', (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'garden-evals-'));
    t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
    const git = (cwd, ...args) => {
      const out = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=', ...args], { cwd, encoding: 'utf8' });
      assert.equal(out.status, 0, out.stderr);
      return out.stdout.trim();
    };
    const skill = (d) => `---\nname: s\ndescription: ${d}\n---\n`;
    mkdirSync(path.join(dir, '.claude/skills/s'), { recursive: true });
    mkdirSync(path.join(dir, 'tests/skill-triggers'), { recursive: true });
    writeFileSync(path.join(dir, '.claude/skills/s/SKILL.md'), skill('Use when a.'));
    writeFileSync(path.join(dir, 'tests/skill-triggers/cases.json'), JSON.stringify({ cases: [{ id: 's-1', prompt: 'p', expect: ['s'] }] }));
    git(dir, 'init', '-q');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'base');
    const base = git(dir, 'rev-parse', 'HEAD');
    const calls = [];
    const exec = (cmd, args, opts) => {
      calls.push([cmd, ...args]);
      writeFileSync(path.join(opts.cwd, 'tests/skill-triggers/results.json'), '{}\n');
    };

    writeFileSync(path.join(dir, 'notes.md'), 'prose only\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'prose');
    assert.equal(recordSkillEvals(dir, base, git, exec), false);
    assert.deepEqual(calls, [], 'no description or case changed, so nothing runs');

    writeFileSync(path.join(dir, '.claude/skills/s/SKILL.md'), skill('Use when b.'));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'description');
    assert.equal(recordSkillEvals(dir, base, git, exec), true);
    assert.deepEqual(calls, [['node', 'tools/run-skill-triggers.mjs', '--record', '--for-change', base]]);
    assert.match(git(dir, 'log', '-1', '--format=%B'), /Task: FD-008/);
    assert.equal(git(dir, 'show', '--name-only', '--format=', 'HEAD'), 'tests/skill-triggers/results.json');
  });
});
