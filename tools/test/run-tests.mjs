// `pnpm test` (ADR-0032 Decision 1): the Vitest projects, then every node --test suite under tests/ except the Stryker
// fixture proof (`pnpm test:stryker-fixture`), then the Python tool tests; it stops at the first step that fails.
// The Vitest run also holds the coverage floors of `pnpm test:coverage` (G-034), so nobody runs those tests twice, and
// gives a test 20 seconds where Vitest's own limit is 5: on a busy machine a test that starts a process or reads the
// whole repository took 5 to 9 seconds, and the factory paid for a fix nobody could make (FD-018, run T0-030).
// It first removes the variables git exports to a hook (githooks(5)). Under the pre-push hook they would make every
// test fixture's `git init` and `git commit` act on the repository being pushed instead of the fixture's own folder.
// It also removes the configuration git passes on with `git -c` (GIT_CONFIG_PARAMETERS, GIT_CONFIG_COUNT and its
// GIT_CONFIG_KEY_n and GIT_CONFIG_VALUE_n pairs): the factory pushes with `-c credential.helper=...`, which would hand
// every fixture's git a credential helper.
// With a filter (`pnpm test -- <name>`, as the tasks' verification commands write it) it runs only the Vitest projects,
// with the filter passed on: Vitest fails when no test file matches, so a filter that names nothing never passes silently.
// Vitest matches a filter against the path inside each project, which leaves out the project's own folder, so a filter
// that is a folder of packages/ or apps/ is passed on as that path too (T0-021). Filters come before Vitest's options:
// from the first option on, everything is passed on unchanged, because an option's value looks like a filter.
// Usage: node tools/test/run-tests.mjs [-- <vitest filter>... <vitest option>...]
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const STEPS = [
  { command: 'vitest', args: ['run', '--coverage', '--testTimeout=20000'] },
  { command: 'node', args: ['--test', 'tests/**/!(stryker).test.mjs'] },
  { command: 'node', args: ['tools/test/run-python-tests.mjs'] },
];

// a filtered run covers only part of the code, so the coverage floors would fail it (G-034)
const FILTERED = STEPS[0].args.filter((arg) => arg !== '--coverage');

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

const withWorkspaceFolders = (args) => {
  const option = args.findIndex((arg) => arg.startsWith('-'));
  const filters = option === -1 ? args : args.slice(0, option);
  const folders = filters.flatMap((name) => [`packages/${name}`, `apps/${name}`]).filter((dir) => existsSync(path.join(ROOT, dir)));
  return [...filters, ...folders, ...args.slice(filters.length)];
};

const executable = ({ command, args }) =>
  command === 'vitest' ? [path.join(ROOT, 'node_modules/vitest/vitest.mjs'), ...args] : args;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = withoutHookVariables(process.env);
  const filter = process.argv.slice(2);
  if (filter[0] === '--') filter.shift();
  const steps = filter.length > 0 ? [{ ...STEPS[0], args: [...FILTERED, ...withWorkspaceFolders(filter)] }] : STEPS;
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
