// Runs every Python tool test (tools/**/test_*.py) for `pnpm test` (ADR-0032 Decision 1), each as
// `<python> -I <file>` from the repository root, as CI's documentation job does. The Python is found as the factory
// finds it (tools/factory/runtime/python.mjs): this checkout's .venv, then the main checkout's .venv (a task worktree
// has none), then a python3 or python on the PATH that has PyYAML. With none it fails with the setup command.
// Usage: node tools/test/run-python-tests.mjs
import { spawnSync } from 'node:child_process';
import { globSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolvePython } from '../factory/runtime/python.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The main checkout: the folder that holds the shared .git directory, whichever checkout this runs from. */
function mainCheckout() {
  const r = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' });
  return r.status === 0 ? path.dirname(r.stdout.trim()) : ROOT;
}

const probe = async (name, args) => ({ code: spawnSync(name, args, { cwd: ROOT, stdio: 'ignore' }).status });

let python;
try {
  python = await resolvePython(probe, [ROOT, mainCheckout()]);
} catch (error) {
  console.error(`python tool tests: ${error.message}`);
  process.exit(1);
}

const tests = globSync('tools/**/test_*.py', { cwd: ROOT }).map((rel) => rel.replaceAll('\\', '/')).sort();
if (tests.length === 0) {
  console.error('python tool tests: no tools/**/test_*.py found');
  process.exit(1);
}
const failed = [];
for (const rel of tests) {
  console.log(`python tool tests: ${rel}`);
  const r = spawnSync(python, ['-I', rel], { cwd: ROOT, stdio: 'inherit' });
  if (r.status !== 0) failed.push(rel);
}
if (failed.length > 0) {
  console.error(`python tool tests: ${failed.length} of ${tests.length} failed: ${failed.join(', ')}`);
  process.exit(1);
}
console.log(`python tool tests: ${tests.length} passed with ${python}`);
