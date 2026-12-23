#!/usr/bin/env node
// Prints the project status a session starts with. The status file is a view, never committed, so the hook builds
// every view first (tools/build_views.py, factory/decisions/FD-010.md).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const STATUS = 'docs/process/current-status.md';

/** The context a session starts with: the status file without its generated-file comment. */
export function sessionContext(statusText) {
  if (!statusText) return '';
  const body = statusText.replace(/^<!--[\s\S]*?-->\s*/, '').trim();
  return `Project status (${STATUS}, generated from docs/product/tasks.yaml):\n\n${body}\n`;
}

/** The Pythons to try for FD-010's view build, in order: a checkout's .venv, then the main checkout's (a worktree has none), then the PATH's. */
function pythons(root) {
  const common = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true }).stdout?.trim();
  const dirs = [root, ...(common ? [path.dirname(common)] : [])];
  const venvs = dirs.flatMap((d) => ['.venv/Scripts/python.exe', '.venv/bin/python'].map((rel) => path.join(d, rel))).filter(existsSync);
  return [...venvs, 'python3', 'python'];
}

/** Builds the views with the first Python that can; returns whether one did. A session starts without them otherwise. */
export function buildViews(root) {
  for (const python of pythons(root)) {
    const out = spawnSync(python, ['-I', 'tools/build_views.py'], { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 60_000 });
    if (!out.error && out.status === 0) return true;
  }
  return false;
}

/**
 * What the hook prints: the views are built, then the status file is read. When no Python could build them, it says
 * so, since a status file left by an earlier build may no longer be current (FD-010).
 */
export function startSession(root, build = buildViews) {
  const built = build(root);
  const file = path.join(root, STATUS);
  const context = sessionContext(existsSync(file) ? readFileSync(file, 'utf8') : '');
  if (built) return context;
  return `The views could not be built (python3 -I tools/build_views.py failed), so ${STATUS} and the other views may be missing or out of date; run it before relying on them.\n${context ? `\n${context}` : ''}`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // --build: only build the views, failing when none could be built; the factory runner's setup runs this (FD-010)
  if (process.argv.includes('--build')) process.exit(buildViews(ROOT) ? 0 : 1);
  process.stdout.write(startSession(ROOT));
}
