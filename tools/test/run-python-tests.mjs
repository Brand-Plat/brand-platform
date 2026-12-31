// Runs every Python tool test (tools/**/test_*.py) for `pnpm test` (ADR-0032 Decision 1), each as
// `<python> -I <file>` from the repository root, as CI's documentation job does. The Python is found as the factory
// finds it (tools/factory/runtime/python.mjs): this checkout's .venv, then the main checkout's .venv (a task worktree
// has none), then a python3 or python on the PATH that has PyYAML. With none it fails with the setup command.
// Several files run at once (FD-018): each only reads the repository and writes in a temporary folder of its own. A
// file's output is printed whole when it ends, with its time, so two files never mix.
// Usage: node tools/test/run-python-tests.mjs
import { spawn, spawnSync } from 'node:child_process';
import { globSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolvePython } from '../factory/runtime/python.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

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
const runFile = (rel) =>
  new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(python, ['-I', rel], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', (text) => (output += text));
    child.on('error', (error) => (output += `${error.message}\n`));
    child.on('close', (status) => {
      console.log(`python tool tests: ${rel} (${((Date.now() - started) / 1000).toFixed(1)}s)\n${output.trimEnd()}`);
      resolve(status === 0);
    });
  });

// one core stays free, and more than six gains little speed for the memory, as for the mutation check (FD-014 item 5)
const AT_ONCE = Math.min(6, Math.max(1, availableParallelism() - 1));
const failed = [];
const waiting = [...tests];
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let rel = waiting.shift(); rel; rel = waiting.shift()) if (!(await runFile(rel))) failed.push(rel);
  }),
);
failed.sort();
if (failed.length > 0) {
  console.error(`python tool tests: ${failed.length} of ${tests.length} failed: ${failed.join(', ')}`);
  process.exit(1);
}
console.log(`python tool tests: ${tests.length} passed with ${python}`);
