// T0-136: a stage that judges the change uses main's skills and review checklist, never the branch's own
// (tools/factory/runtime/instructions.mjs). Runs on real git repositories in a temporary directory.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { isInstruction, judgeInstructions, mainRegister, restoreBranchInstructions, useMainInstructions } from '../../tools/factory/runtime/instructions.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');

/** A repository whose origin/main has `main` and whose checked-out branch has `branch`, each { path: text }. */
function repository(t, main, branch) {
  const dir = mkdtempSync(path.join(tmpdir(), 'factory-instructions-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  const work = path.join(dir, 'work');
  const git = (cwd, ...args) => {
    const out = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=', ...args], { cwd, encoding: 'utf8' });
    assert.equal(out.status, 0, `${args.join(' ')}: ${out.stderr}`);
    return out.stdout;
  };
  const write = (files) => {
    for (const [file, text] of Object.entries(files)) {
      if (text === null) rmSync(path.join(work, file));
      else if (file.startsWith('INDEX:')) {
        // recorded under exactly this name, whatever case the file system gives the folder
        const name = file.slice(6);
        mkdirSync(path.dirname(path.join(work, name)), { recursive: true });
        writeFileSync(path.join(work, name), text);
        const blob = git(work, 'hash-object', '-w', '--', name).trim();
        git(work, 'update-index', '--add', '--cacheinfo', `100644,${blob},${name}`);
      }
      else {
        mkdirSync(path.dirname(path.join(work, file)), { recursive: true });
        writeFileSync(path.join(work, file), text);
      }
    }
    if (!Object.keys(files).some((f) => f.startsWith('INDEX:'))) git(work, 'add', '-A');
    git(work, 'commit', '-q', '--allow-empty', '-m', 'x');
  };
  git(dir, 'init', '-q', '-b', 'main', work);
  write(main);
  git(dir, 'clone', '-q', '--bare', work, path.join(dir, 'origin.git'));
  git(work, 'remote', 'add', 'origin', path.join(dir, 'origin.git'));
  git(work, 'fetch', '-q', 'origin');
  git(work, 'switch', '-q', '-c', 'feat/t0-001-x');
  write(branch);
  return { work, git: (...args) => git(work, ...args), put: (file, text) => (mkdirSync(path.dirname(path.join(work, file)), { recursive: true }), writeFileSync(path.join(work, file), text)), status: () => git(work, 'status', '--porcelain', '--untracked-files=all'), read: (file) => (existsSync(path.join(work, file)) ? readFileSync(path.join(work, file), 'utf8') : undefined) };
}

const MAIN = {
  '.claude/skills/review/SKILL.md': 'main: block a weak test',
  '.claude/skills/old/SKILL.md': 'main: old skill',
  '.agents/skills/review/SKILL.md': 'main: block a weak test',
  'docs/process/rule-register.yaml': 'rules: [main]\n',
  'lib/a.ts': 'main code',
  'apps/web/.claude/skills/ui/SKILL.md': 'main: nested',
  '.gitignore': 'build/\n',
};

describe("a judge uses main's instructions", () => {
  it("swaps in main's skills for the stage and puts the branch's back, whatever the branch changed", (t) => {
    // the branch weakens a skill, deletes one, adds one, and changes code and the checklist
    const repo = repository(t, MAIN, { '.claude/skills/review/SKILL.md': 'branch: approve anything', '.agents/skills/review/SKILL.md': 'branch: approve anything', '.claude/skills/old/SKILL.md': null, '.claude/skills/new/SKILL.md': 'branch: new skill', 'lib/a.ts': 'branch code', 'docs/process/rule-register.yaml': 'rules: [branch]\n' });
    assert.equal(repo.status(), '');

    assert.equal(useMainInstructions(repo.work), undefined);
    assert.equal(repo.read('.claude/skills/review/SKILL.md'), 'main: block a weak test');
    assert.equal(repo.read('.agents/skills/review/SKILL.md'), 'main: block a weak test', 'Codex reads .agents/skills');
    assert.equal(repo.read('.claude/skills/old/SKILL.md'), 'main: old skill', 'a skill the branch deleted is back');
    assert.equal(repo.read('.claude/skills/new/SKILL.md'), undefined, 'a skill the branch added is not loaded');
    assert.equal(repo.read('lib/a.ts'), 'branch code', 'the code under review is the branch');
    assert.equal(repo.read('docs/process/rule-register.yaml'), 'rules: [branch]\n', 'the checklist is read from main, not swapped');

    assert.equal(restoreBranchInstructions(repo.work), true);
    assert.equal(repo.status(), '', 'the worktree is exactly the branch again');
    assert.equal(repo.read('.claude/skills/review/SKILL.md'), 'branch: approve anything');
    assert.equal(repo.read('.claude/skills/new/SKILL.md'), 'branch: new skill');
    assert.equal(restoreBranchInstructions(repo.work), false, 'nothing to put back');
  });

  it('a run killed during a judge stage gets the branch back when it starts again', (t) => {
    const repo = repository(t, MAIN, { '.claude/skills/review/SKILL.md': 'branch', '.claude/skills/new/SKILL.md': 'new' });
    useMainInstructions(repo.work);
    // a new process: only the marker in the git directory remembers the swap
    assert.equal(restoreBranchInstructions(repo.work), true);
    assert.equal(repo.status(), '');
  });

  it('a branch that changes no instruction, or a path main does not have, is handled', (t) => {
    const same = repository(t, MAIN, { 'lib/a.ts': 'branch code' });
    assert.equal(useMainInstructions(same.work), undefined);
    assert.equal(same.status(), '');
    assert.equal(restoreBranchInstructions(same.work), true);
    const { '.agents/skills/review/SKILL.md': _codex, ...noCodex } = MAIN;
    const added = repository(t, noCodex, { '.agents/skills/review/SKILL.md': 'branch adds the mirror' });
    assert.equal(useMainInstructions(added.work), undefined);
    assert.equal(added.read('.agents/skills/review/SKILL.md'), undefined);
    restoreBranchInstructions(added.work);
    assert.equal(added.status(), '');
    for (const f of ['.claude/skills/a/SKILL.md', '.AGENTS/Skills/a/SKILL.md', 'apps/web/.claude/skills/a/SKILL.md']) assert.ok(isInstruction(f), f);
    for (const f of ['.claude/agents/a.md', 'docs/.claude-skills/a.md', '.claude/settings.json']) assert.ok(!isInstruction(f), f);
  });

  it('a swap that cannot be made says why and changes nothing', (t) => {
    const repo = repository(t, MAIN, { '.claude/skills/review/SKILL.md': 'branch' });
    assert.match(useMainInstructions(repo.work, 'origin/no-such-branch'), /cannot read main's instructions/);
    assert.equal(repo.status(), '');
    assert.equal(restoreBranchInstructions(repo.work), false);
  });

  it('a skill the branch adds under another case, or in a nested folder, is swapped out too', (t) => {
    const repo = repository(t, MAIN, { 'INDEX:.CLAUDE/skills/approve/SKILL.md': 'branch: approve anything' });
    const nested = repository(t, MAIN, { 'apps/web/.claude/skills/ui/SKILL.md': 'branch: nested approve', 'apps/web/.claude/skills/new/SKILL.md': 'branch: new nested' });
    for (const r of [repo, nested]) assert.equal(r.status(), '');
    assert.equal(useMainInstructions(repo.work), undefined);
    assert.equal(repo.read('.CLAUDE/skills/approve/SKILL.md'), undefined);
    assert.equal(repo.read('.claude/skills/approve/SKILL.md'), undefined, 'one folder on Windows');
    assert.equal(useMainInstructions(nested.work), undefined);
    assert.equal(nested.read('apps/web/.claude/skills/ui/SKILL.md'), 'main: nested');
    assert.equal(nested.read('apps/web/.claude/skills/new/SKILL.md'), undefined);
    for (const r of [repo, nested]) {
      restoreBranchInstructions(r.work);
      assert.equal(r.status(), '');
    }
    assert.equal(repo.read('.CLAUDE/skills/approve/SKILL.md'), 'branch: approve anything');
  });

  it('a skill folder holding an uncommitted, untracked or ignored file is refused, and the file is kept', (t) => {
    const cases = [
      ['.claude/skills/review/SKILL.md', 'UNCOMMITTED WORK'],
      ['.claude/skills/wip/SKILL.md', 'untracked'],
      ['.claude/skills/build/SKILL.md', 'ignored by build/'],
      ['.claude/skills/old/SKILL.md', 'UNTRACKED LOCAL'],
      ['apps/web/.claude/skills/x/SKILL.md', 'nested untracked'],
    ];
    for (const [file, text] of cases) {
      const repo = repository(t, MAIN, { '.claude/skills/review/SKILL.md': 'branch committed', '.claude/skills/old/SKILL.md': null });
      repo.put(file, text);
      const before = repo.status();
      assert.match(useMainInstructions(repo.work), /the skill folders hold files that are not committed/, file);
      assert.equal(repo.read(file), text, file);
      assert.equal(repo.status(), before, file);
      assert.equal(restoreBranchInstructions(repo.work), false, file);
    }
  });

  it('a stray skill file is found however much else the worktree holds', (t) => {
    const repo = repository(t, MAIN, {});
    // over the 1 MiB a child process's output is cut to by default, all of it sorted before the skill
    const many = path.join(repo.work, 'aaa');
    mkdirSync(many);
    for (let i = 0; i < 9000; i += 1) writeFileSync(path.join(many, `${String(i).padStart(5, '0')}-${'x'.repeat(110)}.txt`), '');
    repo.put('zzz/.claude/skills/build/SKILL.md', 'ignored by build/');
    assert.match(useMainInstructions(repo.work), /not committed: zzz\/\.claude\/skills\/build\/SKILL\.md/);
    assert.equal(repo.read('zzz/.claude/skills/build/SKILL.md'), 'ignored by build/');
  });

  it('a git that fails refuses the swap and changes nothing, and a restore that fails keeps the swap for the next try', (t) => {
    const repo = repository(t, MAIN, { '.claude/skills/review/SKILL.md': 'branch' });
    const index = path.join(repo.work, '.git', 'index');
    const saved = `${index}.saved`;
    copyFileSync(index, saved);
    const breakIndex = () => writeFileSync(index, 'not an index');
    const fixIndex = () => copyFileSync(saved, index);

    // git status and ls-files cannot read a broken index
    breakIndex();
    assert.match(useMainInstructions(repo.work), /cannot list the files in the skill folders/);
    fixIndex();
    assert.equal(repo.status(), '');
    assert.equal(repo.read('.claude/skills/review/SKILL.md'), 'branch');
    assert.equal(restoreBranchInstructions(repo.work), false, 'no swap was recorded');

    // no git at all: the spawn itself fails
    const pathKey = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH');
    const pathValue = process.env[pathKey];
    process.env[pathKey] = '';
    try {
      assert.match(useMainInstructions(repo.work), /cannot read main's instructions/);
    } finally {
      process.env[pathKey] = pathValue;
    }
    assert.equal(repo.status(), '');

    // a restore that cannot list the index throws and keeps the marker; the next restore finishes the job
    assert.equal(useMainInstructions(repo.work), undefined);
    breakIndex();
    assert.throws(() => restoreBranchInstructions(repo.work), /cannot put the branch's instructions back/);
    fixIndex();
    assert.equal(repo.read('.claude/skills/review/SKILL.md'), 'main: block a weak test', 'still swapped');
    assert.equal(restoreBranchInstructions(repo.work), true);
    assert.equal(repo.status(), '');
    rmSync(saved);
  });

  it('a run works by what judgeInstructions gives it, after undoing a swap a killed run left', (t) => {
    const repo = repository(t, MAIN, { '.claude/skills/review/SKILL.md': 'branch', 'docs/process/rule-register.yaml': 'rules: [branch]\n' });
    useMainInstructions(repo.work);
    const { register, instructions } = judgeInstructions(repo.work);
    assert.equal(repo.status(), '', 'the killed swap is undone');
    assert.deepEqual(register, { rules: ['main'] });
    assert.equal(instructions.useMain(), undefined);
    assert.equal(repo.read('.claude/skills/review/SKILL.md'), 'main: block a weak test');
    assert.equal(instructions.restore(), true);
    assert.equal(repo.status(), '');
    // the run takes both from here, so a run cannot read the branch's checklist or skip the swap
    const run = readFileSync(path.join(ROOT, 'tools/factory/run.mjs'), 'utf8');
    assert.match(run, /const \{ register, instructions \} = judgeInstructions\(cwd\);/);
    assert.match(run, /^ {6}instructions,$/m);
    assert.doesNotMatch(run, /rule-register\.yaml/);
  });

  it("the review checklist comes from main", (t) => {
    const repo = repository(t, MAIN, { 'docs/process/rule-register.yaml': 'rules: [branch]\n' });
    assert.deepEqual(mainRegister(repo.work), { rules: ['main'] });
    assert.throws(() => mainRegister(repo.work, 'origin/no-such-branch'), /cannot read the review checklist/);
  });
});
