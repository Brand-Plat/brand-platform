// A throwaway repository that holds this repository's hooks, for tests/hooks/hooks.test.mjs and pre-push.test.mjs (FD-018).
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const which = (name) => execFileSync('sh', ['-c', `command -v ${name}`], { encoding: 'utf8' }).trim();

export const WINDOWS = process.platform === 'win32';
export const GIT = WINDOWS
  ? execFileSync('where', ['git'], { encoding: 'utf8' }).split(os.EOL).find((p) => p.endsWith(path.join('cmd', 'git.exe')))
  : 'git';

export function hookEnv(bin, home) {
  if (!WINDOWS) return { PATH: bin, HOME: home };
  const { SystemRoot, LOCALAPPDATA } = process.env;
  return { PATH: [bin, path.dirname(GIT)].join(path.delimiter), HOME: home, SystemRoot, LOCALAPPDATA };
}

export function toolBin(extra = {}) {
  const bin = mkdtempSync(path.join(os.tmpdir(), 'bin-'));
  for (const name of ['git', 'node', 'python3']) {
    if (!WINDOWS) symlinkSync(which(name), path.join(bin, name));
    else if (name !== 'git') writeFileSync(path.join(bin, name), `#!/bin/sh\nexec "${which(name)}" "$@"\n`);
  }
  for (const [name, body] of Object.entries(extra)) {
    writeFileSync(path.join(bin, name), body);
    chmodSync(path.join(bin, name), 0o755);
  }
  return bin;
}

export const DOC_CHECKS = ['check_docs.py', 'check_contracts.py', 'check_events.py', 'check_roles.py', 'check_gates.py', 'check_rules.py', 'check_naming.py', 'icm_walk_test.py', 'tasks/check.py'];
export function scratch() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'hooks-'));
  const git = (...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.test');
  git('config', 'user.name', 'Test');
  git('config', 'commit.gpgsign', 'false');
  mkdirSync(path.join(dir, 'tools'), { recursive: true });
  for (const f of ['check_commit.py', 'catalogue.py', 'check-hygiene.mjs', 'sync-agent-skills.mjs']) cpSync(path.join(REPO, 'tools', f), path.join(dir, 'tools', f));
  cpSync(path.join(REPO, 'tools', 'tasks', 'load.py'), path.join(dir, 'tools', 'tasks', 'load.py'));
  writeFileSync(path.join(dir, 'tools/check-test-quality.mjs'), '');
  for (const f of DOC_CHECKS) writeFileSync(path.join(dir, 'tools', f), `print("${f} ran")\n`);
  cpSync(path.join(REPO, '.githooks'), path.join(dir, '.githooks'), { recursive: true });
  mkdirSync(path.join(dir, 'docs/product/tasks'), { recursive: true });
  writeFileSync(path.join(dir, 'docs/product/tasks/T0-041.yaml'), 'id: T0-041\ntitle: Inventory\n');
  // the copied tools are the base, so pre-commit reads only the comments a test stages (factory/DECISIONS.md FD-006)
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  git('config', 'core.hooksPath', '.githooks');
  return { dir, git };
}

export function commit(ctx, bin, message, file = ['notes.md', 'hello\n']) {
  writeFileSync(path.join(ctx.dir, file[0]), file[1]);
  ctx.git('add', '-A');
  return spawnSync(GIT, ['commit', '-m', message], { cwd: ctx.dir, encoding: 'utf8', env: hookEnv(bin, ctx.dir) });
}
