// The instructions a judge works by come from main, never from the branch it judges (T0-136). A branch may change a
// skill, and merges it after two reviews (factory/DECISIONS.md item 3), so a review that loaded the branch's skills
// would be judged by rules the change itself wrote. Before a read-only stage the skill directories in the worktree
// are swapped for main's; afterwards the branch's come back. The index is never touched, so the branch's own files
// stay what git has; a marker in the worktree's git directory lets a run killed mid-stage put them back on restart.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';

// where Claude Code (.claude/skills) and Codex (.agents/skills) load a project's skills from
export const INSTRUCTION_PATHS = ['.claude/skills', '.agents/skills'];
const REGISTER = 'docs/process/rule-register.yaml';
const MARKER = 'factory-main-instructions.json';

const git = (cwd, args) => spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true });
const lines = (out) => out.stdout.split('\0').filter(Boolean);

function marker(cwd) {
  const dir = git(cwd, ['rev-parse', '--absolute-git-dir']);
  return dir.status === 0 ? path.join(dir.stdout.trim(), MARKER) : undefined;
}

/** The files under the instruction paths at `ref` (a tree-ish), or undefined when git cannot read it. */
function filesAt(cwd, ref) {
  const out = git(cwd, ['ls-tree', '-r', '-z', '--name-only', '--end-of-options', ref, '--', ...INSTRUCTION_PATHS]);
  return out.status === 0 ? lines(out) : undefined;
}

/** The instruction files the index has: the branch's own. */
const indexed = (cwd) => lines(git(cwd, ['ls-files', '-z', '--', ...INSTRUCTION_PATHS]));

/**
 * Puts main's skills into the worktree in place of the branch's. Returns why it could not, having changed nothing,
 * or undefined. A swap still in place from a killed run is undone first.
 */
export function useMainInstructions(cwd, ref = 'origin/main') {
  restoreBranchInstructions(cwd);
  const file = marker(cwd);
  const main = filesAt(cwd, `${ref}^{tree}`);
  if (!file || !main) return `cannot read main's instructions from ${ref}`;
  const branch = new Set(indexed(cwd));
  // the files only main has: the restore deletes exactly these, since the index does not know them
  writeFileSync(file, `${JSON.stringify({ ref, added: main.filter((f) => !branch.has(f)) })}\n`);
  const present = INSTRUCTION_PATHS.filter((p) => main.some((f) => f.startsWith(`${p}/`)) || [...branch].some((f) => f.startsWith(`${p}/`)));
  // git restore makes the worktree match main below each path: changed files, deleted ones and ones only the branch has
  const out = present.length ? git(cwd, ['restore', `--source=${ref}`, '--worktree', '--', ...present]) : { status: 0 };
  if (out.status !== 0) {
    restoreBranchInstructions(cwd);
    return `cannot put main's instructions in the worktree: ${String(out.stderr).trim()}`;
  }
  return undefined;
}

/** Puts the branch's skills back after useMainInstructions. Returns whether there was a swap to undo; throws when git cannot. */
export function restoreBranchInstructions(cwd) {
  const file = marker(cwd);
  if (!file || !existsSync(file)) return false;
  const { added = [] } = JSON.parse(readFileSync(file, 'utf8'));
  for (const f of added) rmSync(path.join(cwd, f), { force: true });
  const present = INSTRUCTION_PATHS.filter((p) => indexed(cwd).some((f) => f.startsWith(`${p}/`)));
  const out = present.length ? git(cwd, ['restore', '--worktree', '--', ...present]) : { status: 0 };
  if (out.status !== 0) throw new Error(`cannot put the branch's instructions back in ${cwd}: ${String(out.stderr).trim()}`);
  rmSync(file);
  return true;
}

/** The review checklist (docs/process/rule-register.yaml) as main has it. */
export function mainRegister(cwd, ref = 'origin/main') {
  const out = git(cwd, ['show', `${ref}:${REGISTER}`]);
  if (out.status !== 0) throw new Error(`cannot read the review checklist from ${ref}: ${String(out.stderr).trim()}`);
  return parse(out.stdout);
}
