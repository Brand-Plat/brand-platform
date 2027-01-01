// `pnpm test:contract` (gate G-021): the contract tests, the *.contract.test.ts files, which need no Docker. With a filter
// (`pnpm test:contract -- <name>`) it runs only the files whose path contains it, and fails when none does. It takes no
// Vitest option (tools/test/run-filtered.mjs).
// Usage: node tools/test/run-contract.mjs [-- <file filter>...]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runFiltered, vitestArgsFor } from './run-filtered.mjs';

const CONFIG = 'tools/test/vitest.contract.config.mjs';

export const vitestArgs = (args) => vitestArgsFor(CONFIG, args);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runFiltered({ name: 'pnpm test:contract', tests: 'contract tests', config: CONFIG });
}
