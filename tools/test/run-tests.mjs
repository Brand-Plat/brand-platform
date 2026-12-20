// `pnpm test` (ADR-0032 Decision 1): the Vitest projects, then every node --test suite under tests/ except the Stryker
// fixture proof (`pnpm test:stryker-fixture`), plus the S-001 spike's suites, then the Python tool tests; it stops at
// the first step that fails.
// It first removes the variables git exports to a hook (githooks(5)). Under the pre-push hook they would make every
// test fixture's `git init` and `git commit` act on the repository being pushed instead of the fixture's own folder.
// It also removes the configuration git passes on with `git -c` (GIT_CONFIG_PARAMETERS, GIT_CONFIG_COUNT and its
// GIT_CONFIG_KEY_n and GIT_CONFIG_VALUE_n pairs): the factory pushes with `-c credential.helper=...`, which would hand
// every fixture's git a credential helper.
// With a filter (`pnpm test -- <name>`, as the tasks' verification commands write it) it runs only the Vitest projects,
// with the filter passed on: Vitest fails when no test file matches, so a filter that names nothing never passes silently.
// Usage: node tools/test/run-tests.mjs [-- <vitest filter>...]
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const STEPS = [
  { command: 'vitest', args: ['run'] },
  // the S-001 spike's suites run here too, on its never-merged branch (founder decision, 2026-12-20)
  { command: 'node', args: ['--test', 'tests/**/!(stryker).test.mjs', 'spikes/s-001/**/*.test.mjs'] },
  { command: 'node', args: ['tools/test/run-python-tests.mjs'] },
];

const HOOK_VARIABLES = new Set([
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_COMMON_DIR',
  'GIT_PREFIX',
  'GIT_CONFIG_PARAMETERS',
  'GIT_CONFIG_COUNT',
]);
const CONFIG_PAIR = /^GIT_CONFIG_(KEY|VALUE)_\d+$/;
export const withoutHookVariables = (env) =>
  Object.fromEntries(Object.entries(env).filter(([key]) => !HOOK_VARIABLES.has(key) && !CONFIG_PAIR.test(key)));

// node runs the steps directly, not through a shell, so the glob reaches node --test unexpanded
const executable = ({ command, args }) =>
  command === 'vitest' ? [path.join(ROOT, 'node_modules/vitest/vitest.mjs'), ...args] : args;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = withoutHookVariables(process.env);
  const filter = process.argv.slice(2);
  if (filter[0] === '--') filter.shift();
  const steps = filter.length > 0 ? [{ ...STEPS[0], args: [...STEPS[0].args, ...filter] }] : STEPS;
  if (filter.length > 0) console.log(`pnpm test: a filter was given, so only Vitest runs, with ${filter.join(' ')}`);
  for (const step of steps) {
    const r = spawnSync(process.execPath, executable(step), { cwd: ROOT, stdio: 'inherit', env });
    if (r.status !== 0) {
      console.error(`pnpm test: ${step.command} ${step.args.join(' ')} failed`);
      process.exit(r.status ?? 1);
    }
  }
  console.log(filter.length > 0 ? 'pnpm test: the filtered Vitest run passed' : 'pnpm test: Vitest, node --test and the Python tool tests passed');
}
