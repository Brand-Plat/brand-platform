// The instructions a judge works by come from main, never from the branch it judges (T0-136). A branch may change a
// skill, and plain skills merge on the factory's checks (factory/DECISIONS.md item 8), so a review that loaded the branch's
// skills would be judged by rules the change itself wrote. Before a read-only stage every skill file in the worktree
// is swapped for main's; afterwards the branch's come back. The index is never touched, so the branch stays what git
// has; a marker in the worktree's git directory lets a run killed mid-stage put the branch's files back on restart.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';

// Claude Code loads skills from .claude/skills and Codex from .agents/skills, at the root or below any folder.
// Folder names match in any case, because on Windows .CLAUDE and .claude are one folder.
export const isInstruction = (file) => /(?:^|\/)\.(?:claude|agents)\/skills(?=\/)/i.test(file);
const REGISTER = 'docs/process/rule-register.yaml';
const MARKER = 'factory-main-instructions.json';

// the skill folders as git pathspecs, for git status to list only them
const SKILL_PATHSPECS = [':(icase,glob)**/.claude/skills/**', ':(icase,glob)**/.agents/skills/**'];

// literal: the paths are file names, never patterns. A large output is read whole, never cut short, and a git that
// failed or was cut short is never read as an empty list
const git = (cwd, args, { input, literal = false } = {}) => spawnSync('git', args, { cwd, input, encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 28, env: { ...process.env, GIT_LITERAL_PATHSPECS: literal ? '1' : '0' } });
const ok = (out) => out.status === 0 && !out.error;
const nul = (out) => (ok(out) ? out.stdout.split('\0').filter(Boolean) : undefined);
const errorOf = (out) => String(out.stderr || out.error?.message || `git exited ${out.status}`).trim();

function marker(cwd) {
  const dir = git(cwd, ['rev-parse', '--absolute-git-dir']);
  return ok(dir) ? path.join(dir.stdout.trim(), MARKER) : undefined;
}

/** The instruction files the index has, the branch's own, or undefined when git cannot list them. */
const indexed = (cwd) => nul(git(cwd, ['ls-files', '-z']))?.filter(isInstruction);

/** Writes `files` from `source` (a commit, or the index when undefined) into the worktree only. */
function restoreFiles(cwd, files, source) {
  if (!files.length) return { status: 0 };
  return git(cwd, ['restore', ...(source ? [`--source=${source}`] : []), '--worktree', '--pathspec-from-file=-', '--pathspec-file-nul'], { input: files.join('\0'), literal: true });
}

/**
 * Puts main's skill files into the worktree in place of the branch's. Returns why it could not, having changed
 * nothing, or undefined. A swap still in place from a killed run is undone first. Refuses while a skill folder holds
 * an uncommitted, untracked or ignored file: the swap would destroy it or leave it for the judge to load.
 */
export function useMainInstructions(cwd, ref = 'origin/main') {
  restoreBranchInstructions(cwd);
  const file = marker(cwd);
  const resolved = git(cwd, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`]);
  if (!file || !ok(resolved)) return `cannot read main's instructions from ${ref}`;
  const sha = resolved.stdout.trim();
  const status = nul(git(cwd, ['status', '-z', '--porcelain', '--no-renames', '--ignored', '--untracked-files=all', '--', ...SKILL_PATHSPECS]));
  if (!status) return 'cannot list the files in the skill folders';
  const stray = status.map((entry) => entry.slice(3)).filter(isInstruction);
  if (stray.length) return `the skill folders hold files that are not committed: ${stray.slice(0, 5).join(', ')}`;
  const listed = git(cwd, ['ls-tree', '-r', '-z', '--name-only', sha]);
  const branch = indexed(cwd);
  if (!ok(listed) || !branch) return `cannot read main's or the branch's instructions: ${errorOf(listed)}`;
  const main = nul(listed).filter(isInstruction);
  const inMain = new Set(main);
  const inBranch = new Set(branch);
  // the files only main has: the restore deletes exactly these, since the index does not know them
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, `${JSON.stringify({ sha, added: main.filter((f) => !inBranch.has(f)) })}\n`);
  renameSync(tmp, file);
  // first the branch's own skills go, then main's are written: a file both have under names differing only in case
  // is one file on Windows, and ends as main's
  for (const f of branch.filter((f) => !inMain.has(f))) rmSync(path.join(cwd, f), { force: true });
  const out = restoreFiles(cwd, main, sha);
  if (!ok(out)) {
    restoreBranchInstructions(cwd);
    return `cannot put main's instructions in the worktree: ${errorOf(out)}`;
  }
  return undefined;
}

/** Puts the branch's skill files back after useMainInstructions. Returns whether there was a swap to undo; throws when git cannot. */
export function restoreBranchInstructions(cwd) {
  const file = marker(cwd);
  if (!file || !existsSync(file)) return false;
  const { added = [] } = JSON.parse(readFileSync(file, 'utf8'));
  for (const f of added) rmSync(path.join(cwd, f), { force: true });
  const branch = indexed(cwd);
  const out = branch ? restoreFiles(cwd, branch) : { status: 1, stderr: 'git cannot list the index' };
  if (!ok(out)) throw new Error(`cannot put the branch's instructions back in ${cwd}: ${errorOf(out)}`);
  rmSync(file);
  return true;
}

/** The review checklist (docs/process/rule-register.yaml) as main has it. */
export function mainRegister(cwd, ref = 'origin/main') {
  const out = git(cwd, ['show', `${ref}:${REGISTER}`]);
  if (!ok(out)) throw new Error(`cannot read the review checklist from ${ref}: ${errorOf(out)}`);
  return parse(out.stdout);
}

/**
 * What a run's judges work by, for tools/factory/run.mjs: main's review checklist, and the swap as the agent stage's
 * `instructions` port. A swap a killed run left in the worktree is undone first.
 */
export function judgeInstructions(cwd, ref = 'origin/main') {
  restoreBranchInstructions(cwd);
  return { register: mainRegister(cwd, ref), instructions: { useMain: () => useMainInstructions(cwd, ref), restore: () => restoreBranchInstructions(cwd) } };
}
