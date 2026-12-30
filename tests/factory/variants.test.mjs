// Benchmark variants (tools/factory/bench-variants.yaml, factory/DECISIONS.md FD-004)
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { hideTracked } from '../../tools/factory/runtime/hide.mjs';
import { loadFactory } from '../../tools/factory/run.mjs';
import { parse } from 'yaml';
import { applyVariant, variantOf } from '../../tools/factory/variants.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const VARIANTS = readFileSync(path.join(ROOT, 'tools/factory/bench-variants.yaml'), 'utf8');

describe('benchmark variants', () => {
  it('every variant in the file loads and applies to the real factory', () => {
    const loaded = loadFactory(ROOT);
    for (const name of Object.keys(parse(VARIANTS).variants)) {
      const next = applyVariant(loaded, variantOf(VARIANTS, name), ROOT);
      assert.ok(next.factory.blueprint.stages.implement, name);
    }
  });

  it('lean prompts replace worker text and leave the loaded factory as it was', () => {
    const loaded = loadFactory(ROOT);
    const before = loaded.workers.implementer.text;
    const next = applyVariant(loaded, variantOf(VARIANTS, 'lean-prompts'), ROOT);
    assert.notEqual(next.workers.implementer.text, before);
    assert.doesNotMatch(next.workers.implementer.text, /^---/, 'the front matter is not part of the text');
    assert.equal(next.workers.implementer.workerRole, 'implement', 'the worker keeps its front matter fields');
    assert.equal(loaded.workers.implementer.text, before);
    assert.ok(next.workers.implementer.text.length < before.length / 2, 'the lean prompt is less than half the size');
  });

  it('a turn cap is merged over the stage limits without touching the other stages', () => {
    const loaded = loadFactory(ROOT);
    const next = applyVariant(loaded, variantOf(VARIANTS, 'implement-150-turns'), ROOT);
    const limits = next.factory['x-local'].stageLimits;
    assert.equal(limits.stages.implement.maxTurns, 150);
    assert.deepEqual(limits.stages.plan, loaded.factory['x-local'].stageLimits.stages?.plan);
    assert.notEqual(loaded.factory['x-local'].stageLimits.stages?.implement?.maxTurns, 150);
  });

  it('an unknown variant, key, stage or path is refused', () => {
    assert.throws(() => variantOf(VARIANTS, 'nope'), /no variant nope.*base/);
    assert.throws(() => variantOf('variants:\n  x: { model: opus }\n', 'x'), /unknown key model/);
    assert.throws(() => variantOf('variants:\n  x: { hide: [../etc] }\n', 'x'), /hide lists repository paths/);
    const loaded = loadFactory(ROOT);
    assert.throws(() => applyVariant(loaded, { name: 'x', stageLimits: { shipit: { maxTurns: 1 } } }, ROOT), /no stage shipit/);
    assert.throws(() => applyVariant(loaded, { name: 'x', prompts: 'tools/factory' }, ROOT), /replaces no stage or worker prompt/);
  });
});

describe('hiding tracked files for one launch', () => {
  it('hidden files are gone from disk, invisible to git status and commit -a, and come back unchanged', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'hide-'));
    try {
      const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' });
      git('init', '-q');
      // Git for Windows turns this on for the machine, and the file would come back with CRLF (G-077)
      git('config', 'core.autocrlf', 'false');
      git('config', 'user.email', 'a@example.test');
      git('config', 'user.name', 'a');
      mkdirSync(path.join(dir, '.claude/skills/s'), { recursive: true });
      writeFileSync(path.join(dir, '.claude/skills/s/SKILL.md'), 'skill\n');
      writeFileSync(path.join(dir, 'keep.md'), 'keep\n');
      git('add', '-A');
      git('commit', '-qm', 'base');
      const unhide = hideTracked(dir, ['.claude/skills/']);
      assert.equal(existsSync(path.join(dir, '.claude/skills/s/SKILL.md')), false);
      assert.equal(git('status', '--porcelain'), '', 'git sees no deletion');
      writeFileSync(path.join(dir, 'keep.md'), 'changed\n');
      git('commit', '-qam', 'agent commit');
      assert.match(git('ls-tree', '-r', '--name-only', 'HEAD'), /\.claude\/skills\/s\/SKILL\.md/, 'the agent cannot commit the removal');
      unhide();
      assert.equal(readFileSync(path.join(dir, '.claude/skills/s/SKILL.md'), 'utf8'), 'skill\n');
      assert.equal(git('ls-files', '-v', '.claude').trim().slice(0, 1), 'H', 'skip-worktree is cleared');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('nothing to hide is a no-op', () => {
    assert.doesNotThrow(() => hideTracked(ROOT, [])());
  });
});
