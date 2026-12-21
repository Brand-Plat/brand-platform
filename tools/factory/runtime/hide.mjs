// Hides tracked files from an agent for one launch, for a benchmark variant that asks how a run does without them
// (tools/factory/bench-variants.yaml, factory/DECISIONS.md FD-004): no skills, or no reading-route manifest. The files
// are marked skip-worktree and removed from disk, so `git status`, `git add -A` and `git commit -a` never see them
// as deleted and the agent cannot commit their removal; afterwards they are written back from the index.
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import path from 'node:path';

// literal: the paths written back are file names, never patterns
const git = (cwd, args, input, literal = false) => spawnSync('git', args, { cwd, input, encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 28, env: { ...process.env, GIT_LITERAL_PATHSPECS: literal ? '1' : '0' } });
const must = (out, what) => {
  if (out.status !== 0 || out.error) throw new Error(`${what}: ${String(out.stderr || out.error?.message).trim()}`);
  return out.stdout;
};

/** Hides every tracked file under each of `prefixes` (folders end in /). Returns the function that brings them back. */
export function hideTracked(cwd, prefixes) {
  if (!prefixes?.length) return () => {};
  const files = must(git(cwd, ['ls-files', '-z', '--', ...prefixes]), 'cannot list the files to hide').split('\0').filter(Boolean);
  if (!files.length) return () => {};
  const list = files.join('\0');
  must(git(cwd, ['update-index', '--skip-worktree', '-z', '--stdin'], list), 'cannot mark the files skip-worktree');
  for (const f of files) rmSync(path.join(cwd, f), { force: true });
  return () => {
    must(git(cwd, ['update-index', '--no-skip-worktree', '-z', '--stdin'], list), 'cannot clear skip-worktree');
    must(git(cwd, ['restore', '--worktree', '--pathspec-from-file=-', '--pathspec-file-nul'], list, true), 'cannot write the hidden files back');
  };
}
