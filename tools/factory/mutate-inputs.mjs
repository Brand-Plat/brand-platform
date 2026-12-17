// What the factory validator's mutation check (gate G-068, tools/factory/mutate.mjs) reads, and whether a change since
// a git ref touched any of it. A module of its own, with no side effects, so tests import it without running the check.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const VALIDATOR = 'tools/factory/validate.mjs';
export const TESTS = 'tests/factory/validate.test.mjs';
// what the tests read from the repository root, besides node_modules: each mutant runs in a copy of only these
export const MIRRORED = ['factory', VALIDATOR, TESTS, 'docs/testing/quality-gates.yaml', 'docs/product/tasks.yaml', '.github/CODEOWNERS', '.claude/settings.json', '.codex/hooks.json', '.agents/hooks.json', '.gitignore'];
// what else decides the result: the check itself, the bytes a checkout writes (.gitattributes), the CI job that sets up
// the checkout and the Node version, and the packages the tests run on, with every file pnpm reads to install them
export const INPUTS = [...MIRRORED, '.github/workflows/ci.yml', 'tools/factory/mutate.mjs', 'tools/factory/mutate-inputs.mjs', '.gitattributes', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', '.npmrc', '.pnpmfile.cjs'];

/** The changed paths that can change the check's result: one of INPUTS, or a file under one. */
export const inputsChanged = (changed) => changed.filter((file) => INPUTS.some((input) => file === input || file.startsWith(`${input}/`)));

/**
 * The paths changed between `ref` and HEAD, both sides of a move included, or undefined when git cannot say (an unknown
 * ref, a shallow clone). -z: git otherwise quotes a path with a non-ASCII character, which no prefix would then match.
 */
export function changedSince(ref, cwd = ROOT) {
  const out = spawnSync('git', ['diff', '-z', '--name-only', '--no-renames', '--end-of-options', ref, 'HEAD'], { cwd, encoding: 'utf8', windowsHide: true });
  return out.status === 0 ? out.stdout.split('\0').filter(Boolean) : undefined;
}

/** Why the check can be skipped for a change since `ref`, or undefined when it must run. */
export function skipReason(ref, cwd = ROOT) {
  const changed = changedSince(ref, cwd);
  if (!changed) return undefined;
  return inputsChanged(changed).length ? undefined : `none of the ${changed.length} files changed since ${ref} is read by this check`;
}
