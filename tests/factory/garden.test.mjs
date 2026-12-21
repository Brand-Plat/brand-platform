// Weekly gardening (factory/DECISIONS.md FD-004)
import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { findingLines, gardenPrompt, gardenReport, projectFolder, proseFiles, usageOf } from '../../tools/factory/garden.mjs';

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
