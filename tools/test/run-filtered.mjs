// What `pnpm test:int` and `pnpm test:contract` share: each runs Vitest with a config of its own on the files whose path
// contains a filter. Neither takes a Vitest option, because some of them (--passWithNoTests, --help, -t) exit 0 without
// running a test, and not the location of one test (`<file>:<line>`), which runs a part of a file
// (docs/testing/TEST_INFRASTRUCTURE.md section 1). pnpm passes the `--` of `pnpm test:int -- <name>` on,
// and Vitest does not take what follows a `--` for a filter, so it is dropped here.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const filtersOf = (args) => (args[0] === '--' ? args.slice(1) : args);

/** What Vitest is started with: the config and the filters. */
export const vitestArgsFor = (config, args) => ['run', '--config', config, ...filtersOf(args)];

/** Runs the tests and ends the process with their result; `name` is the command and `tests` what its last line calls them. */
export function runFiltered({ name, tests, config, env = process.env }) {
  const args = process.argv.slice(2);
  const option = filtersOf(args).find((arg) => arg.startsWith('-'));
  const location = filtersOf(args).find((arg) => /:[\d-]+$/.test(arg));
  if (option || location) {
    console.error(`${name} takes file filters only (${name} -- <name>), not the ${option ? `option ${option}` : `location ${location}`}`);
    process.exit(1);
  }
  const vitest = path.join(ROOT, 'node_modules/vitest/vitest.mjs');
  const { status } = spawnSync(process.execPath, [vitest, ...vitestArgsFor(config, args)], { cwd: ROOT, stdio: 'inherit', env });
  console.log(status === 0 ? `${name}: the ${tests} passed` : `${name}: failed`);
  process.exit(status ?? 1);
}
