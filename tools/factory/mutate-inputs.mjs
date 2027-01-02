// What the factory validator's mutation check (gate G-068, tools/factory/mutate.mjs) reads, and whether a change since
// a git ref touched any of it. A module of its own, with no side effects, so tests import it without running the check.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { parseAllDocuments } from 'yaml';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const VALIDATOR = 'tools/factory/validate.mjs';
export const TESTS = 'tests/factory/validate.test.mjs';
// folders the validator only checks are there, so the copy gets them empty and a change below one is no reason to run (FD-014)
export const EXISTING = ['docs/product/tasks', '.claude/skills'];
export const MIRRORED = ['factory', VALIDATOR, 'tools/catalogue.mjs', TESTS, 'docs/testing/gates', '.github/CODEOWNERS', '.claude/settings.json', '.codex/hooks.json', '.agents/hooks.json', '.gitignore'];
const MANIFEST = 'package.json';
const LOCK = 'pnpm-lock.yaml';
export const INPUTS = [...MIRRORED, '.github/workflows/ci.yml', 'tools/factory/mutate.mjs', 'tools/factory/mutate-inputs.mjs', '.gitattributes', MANIFEST, LOCK, 'pnpm-workspace.yaml', '.npmrc', '.pnpmfile.cjs'];
// the packages that the files this check runs import; a change to any other package is no reason to run (FD-023)
export const PACKAGES = ['ajv', 'yaml'];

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

/** What package.json gives this check: all of it, except other packages and scripts that neither install nor run it (FD-023). */
function fromManifest(text) {
  const { dependencies, devDependencies, scripts = {}, ...rest } = JSON.parse(text);
  const wanted = { ...dependencies, ...devDependencies };
  return { rest, wanted: PACKAGES.map((name) => wanted[name]), scripts: Object.entries(scripts).filter(([name]) => /install|prepare|factory:mutate/i.test(name)) };
}

/**
 * What pnpm-lock.yaml gives this check: PACKAGES with everything they need, pnpm itself and the settings. A file it does
 * not know the shape of throws, so the check runs (FD-023).
 */
function fromLock(text) {
  const parsed = parseAllDocuments(text);
  const [error] = parsed.flatMap((document) => document.errors);
  if (error) throw error;
  const documents = parsed.map((document) => document.toJS());
  const { importers, packages, snapshots, ...settings } = documents.pop();
  const used = new Map();
  const add = (name, version) => {
    const key = `${name}@${version}`;
    if (used.has(key)) return;
    const [resolved, needs] = [packages[key.split('(')[0]], snapshots[key]];
    if (!resolved || !needs) throw new Error(`${key} is not in ${LOCK}`);
    used.set(key, { resolved, needs });
    for (const [other, at] of Object.entries({ ...needs.dependencies, ...needs.optionalDependencies })) add(other, at);
  };
  const root = { ...importers['.'].dependencies, ...importers['.'].devDependencies };
  for (const name of PACKAGES) add(name, root[name].version);
  return { pnpm: documents, settings, used };
}

/** Whether package.json and pnpm-lock.yaml give this check the same at `ref` and at HEAD; false when that is not certain (FD-023). */
function samePackages(ref, cwd) {
  const at = (commit, file) => {
    const out = spawnSync('git', ['show', '--end-of-options', `${commit}:${file}`], { cwd, encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
    if (out.status !== 0) throw new Error(`git has no ${file} at ${commit}`);
    return out.stdout;
  };
  try {
    return [[MANIFEST, fromManifest], [LOCK, fromLock]].every(([file, read]) => isDeepStrictEqual(read(at(ref, file)), read(at('HEAD', file))));
  } catch {
    return false;
  }
}

/** Why the check can be skipped for a change since `ref`, or undefined when it must run. */
export function skipReason(ref, cwd = ROOT) {
  const changed = changedSince(ref, cwd);
  if (!changed) return undefined;
  const read = inputsChanged(changed);
  if (!read.length) return `none of the ${changed.length} files changed since ${ref} is read by this check`;
  if (read.every((file) => file === MANIFEST || file === LOCK) && samePackages(ref, cwd)) return `${read.join(' and ')} changed since ${ref} only in what this check does not use`;
  return undefined;
}

/** How many mutants run at once without --jobs: one core stays free, and more than six gains little speed for the memory (FD-014 item 5). */
export const defaultJobs = (cores) => Math.min(6, Math.max(1, cores - 1));
