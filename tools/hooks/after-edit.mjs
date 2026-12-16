#!/usr/bin/env node
// Claude Code PostToolUse hook for Edit and Write (.claude/settings.json): runs Biome on the file just written,
// so formatting is fixed at once and a lint error reaches the agent while the change is in front of it, not at
// commit. Silent when the file is clean or Biome does not cover it (biome.json `files.includes`). On a lint error
// it exits 2 with Biome's report on stderr, which Claude Code shows the agent. It never blocks for its own
// failure: the pre-commit hook and CI run the same check.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const BIOME = path.join(ROOT, 'node_modules', '@biomejs', 'biome', 'bin', 'biome');
const EXTENSIONS = /\.(m?[jt]sx?|c[jt]s|jsonc?|css)$/i;

/** The repository-relative path of the file an Edit or Write event wrote, or null for anything else. */
export function editedFile(event, root = ROOT) {
  const file = event?.tool_input?.file_path;
  if (typeof file !== 'string' || !EXTENSIONS.test(file)) return null;
  const relative = path.relative(root, path.resolve(root, file));
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return relative.split(path.sep).join('/');
}

/** The hook's answer to Biome's result: silent on success, exit 2 with the report on a remaining error. */
export function afterEditOutput(file, biome) {
  if (!biome || biome.error || biome.status === 0) return { stderr: '', exitCode: 0 };
  const report = `${biome.stdout ?? ''}${biome.stderr ?? ''}`.trim().slice(-4000);
  return { stderr: `Biome found problems it could not fix in ${file}; fix them now:\n${report}`, exitCode: 2 };
}

export function run(stdin) {
  let event;
  try {
    event = JSON.parse(stdin || '{}');
  } catch {
    return { stderr: '', exitCode: 0 };
  }
  const file = editedFile(event);
  if (!file || !existsSync(BIOME) || !existsSync(path.join(ROOT, file))) return { stderr: '', exitCode: 0 };
  const biome = spawnSync(process.execPath, [BIOME, 'check', '--write', '--no-errors-on-unmatched', file], { cwd: ROOT, encoding: 'utf8', timeout: 30_000 });
  return afterEditOutput(file, biome);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let stdin = '';
  try {
    stdin = readFileSync(0, 'utf8');
  } catch {
    // no event: nothing was edited
  }
  const out = run(stdin);
  if (out.stderr) process.stderr.write(`${out.stderr}\n`);
  process.exitCode = out.exitCode;
}
