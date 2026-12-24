// The backlog as one file per task, read from a checkout and from git (factory/decisions/FD-013.md).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { readEntries, readTasksAt, TASKS } from '../../tools/catalogue.mjs';
import { checkBenchmark } from '../../tools/factory/bench.mjs';
import { filesForFounder } from '../../tools/factory/runtime/stages.mjs';
import { taskTitle } from '../../tools/factory/watch.mjs';

const task = (id, status = 'planned', title = `Task ${id}`) => `id: ${id}\nkind: task\nstage: '0'\ntitle: ${title}\nstatus: ${status}\ndepends: []\n`;

/** A git repository whose first commit has the single docs/product/tasks.yaml and whose second has the folder. */
function history(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'backlog-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => {
    const out = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
    if (out.status !== 0) throw new Error(out.stderr);
    return out.stdout.trim();
  };
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.test');
  git('config', 'user.name', 'test');
  git('config', 'commit.gpgsign', 'false');
  git('commit', '-q', '--allow-empty', '-m', 'root'); // every merge the benchmark names has a parent (FD-013; checkBenchmark compares base with merged^1)
  mkdirSync(path.join(dir, 'docs/product'), { recursive: true });
  writeFileSync(path.join(dir, 'docs/product/tasks.yaml'), 'schema: 1\ntasks:\n- id: T0-001\n  title: Old\n  status: planned\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'one file');
  const before = git('rev-parse', 'HEAD');
  rmSync(path.join(dir, 'docs/product/tasks.yaml'));
  mkdirSync(path.join(dir, TASKS));
  writeFileSync(path.join(dir, TASKS, 'T0-001.yaml'), task('T0-001', 'done'));
  writeFileSync(path.join(dir, TASKS, 'T0-002.yaml'), task('T0-002'));
  writeFileSync(path.join(dir, TASKS, 'README.md'), '# Backlog\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'one file per task');
  return { dir, git, before, after: git('rev-parse', 'HEAD') };
}

describe('the backlog in git', () => {
  it('readTasksAt reads the folder, and the one tasks.yaml of a commit from before the split', (t) => {
    const { dir, before, after } = history(t);
    assert.deepEqual(readTasksAt(dir, after).map((x) => [x.id, x.status]), [['T0-001', 'done'], ['T0-002', 'planned']]);
    assert.deepEqual(readTasksAt(dir, before).map((x) => [x.id, x.title]), [['T0-001', 'Old']]);
    assert.throws(() => readTasksAt(dir, 'no-such-ref'), /no backlog at no-such-ref/);
  });

  it('the benchmark finds a task at a merge in either layout', (t) => {
    const { git, before, after } = history(t);
    const gitThrowing = (args) => git(...args);
    for (const merged of [before, after]) {
      const text = `tasks:\n  - { id: T0-001, pr: 9, merged: ${merged}, base: x, why: w }\n  - { id: T0-005, pr: 9, merged: ${merged}, base: x, why: w }\n`;
      const [found, missing] = checkBenchmark(text, gitThrowing);
      assert.ok(!found.problems.some((p) => p.includes('no task for it')), `${merged}: T0-001 is in the backlog`);
      assert.ok(missing.problems.includes('T0-005: no task for it in the backlog at merged'), `${merged}: T0-005 is not`);
    }
  });
});

describe('a task file', () => {
  it('that is not YAML names its file', (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'backlog-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    mkdirSync(path.join(dir, TASKS), { recursive: true });
    writeFileSync(path.join(dir, TASKS, 'T0-001.yaml'), 'id: T0-001\nstatus: a: b\n');
    writeFileSync(path.join(dir, TASKS, 'T0-002.yaml'), task('T0-002'));
    assert.throws(() => readEntries(dir, TASKS), /^Error: docs\/product\/tasks\/T0-001\.yaml: not valid YAML/);
  });

  it('a branch from before the split is told to merge main, naming FD-013', () => {
    assert.throws(() => readEntries(os.tmpdir(), TASKS), /docs\/product\/tasks is missing; a branch made before factory\/decisions\/FD-013\.md/);
  });

  it("gives the watch page its title, read again only when the file changes", (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'backlog-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    mkdirSync(path.join(dir, TASKS), { recursive: true });
    const file = path.join(dir, TASKS, 'T0-001.yaml');
    writeFileSync(file, task('T0-001', 'planned', 'First'));
    utimesSync(file, 1000, 1000);
    const cache = new Map();
    assert.equal(taskTitle(dir, 'T0-001', cache), 'First');
    writeFileSync(file, task('T0-001', 'planned', 'Second'));
    utimesSync(file, 1000, 1000);
    assert.equal(taskTitle(dir, 'T0-001', cache), 'First', 'same modification time: the cached title');
    utimesSync(file, 2000, 2000);
    assert.equal(taskTitle(dir, 'T0-001', cache), 'Second');
    assert.equal(taskTitle(dir, 'T0-404', cache), '', 'no such task');
    writeFileSync(file, 'title: a: b\n');
    utimesSync(file, 3000, 3000);
    assert.equal(taskTitle(dir, 'T0-001', cache), '', 'a broken file shows the id alone');
  });
});

describe('the founder files of a run', () => {
  // the run reads main's CODEOWNERS and the task's own file at main and at its head (FD-013 item 2)
  const sys = (files) => ({
    run: async (cmd, args) => {
      const [ref, file] = args[1].split(/:(.*)/s);
      const text = files[`${ref}:${file}`];
      return text === undefined ? { code: 128, stdout: '', stderr: 'no such path' } : { code: 0, stdout: text, stderr: '' };
    },
  });
  const owners = '/docs/product/tasks/ @f\n';

  it("a change to only its own task's status does not need the founder", async () => {
    const files = { 'origin/main:.github/CODEOWNERS': owners, 'origin/main:docs/product/tasks/T0-001.yaml': task('T0-001'), 'HEAD:docs/product/tasks/T0-001.yaml': task('T0-001', 'done') };
    assert.deepEqual(await filesForFounder(sys(files), '.', 'T0-001', ['docs/product/tasks/T0-001.yaml', 'apps/web/a.ts']), []);
  });

  it("another task's file, a new task, or more than the status does", async () => {
    const files = { 'origin/main:.github/CODEOWNERS': owners, 'origin/main:docs/product/tasks/T0-001.yaml': task('T0-001'), 'HEAD:docs/product/tasks/T0-001.yaml': task('T0-001', 'done', 'Renamed') };
    assert.deepEqual(await filesForFounder(sys(files), '.', 'T0-001', ['docs/product/tasks/T0-001.yaml']), ['docs/product/tasks/T0-001.yaml']);
    assert.deepEqual(await filesForFounder(sys(files), '.', 'T0-001', ['docs/product/tasks/T0-002.yaml']), ['docs/product/tasks/T0-002.yaml']);
    assert.deepEqual(await filesForFounder(sys(files), '.', 'T0-003', ['docs/product/tasks/T0-003.yaml']), ['docs/product/tasks/T0-003.yaml'], 'a task file main does not have');
  });
});
