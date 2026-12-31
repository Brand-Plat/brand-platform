// G-032: what `pnpm test:int` starts (tools/test/run-int.mjs). pnpm passes the `--` of `pnpm test:int -- <name>` on, and
// Vitest does not take what follows a `--` for a filter, so the runner removes it.
// Run: node --test tests/test-stack/int-runner.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RYUK_IMAGE, vitestArgs } from '../../tools/test/run-int.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const RUN = ['run', '--config', 'tools/test/vitest.int.config.mjs'];

test('G-032: a filter is passed on without its --', () => {
  assert.deepEqual(vitestArgs(['--', 'inventory']), [...RUN, 'inventory']);
  assert.deepEqual(vitestArgs(['inventory']), [...RUN, 'inventory']);
  assert.deepEqual(vitestArgs([]), RUN);
});

test('G-032: pnpm test:int starts the runner, and the cleanup container is pinned by digest', () => {
  const { scripts } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(scripts['test:int'], 'node tools/test/run-int.mjs');
  assert.match(RYUK_IMAGE, /^testcontainers\/ryuk@sha256:[0-9a-f]{64}$/);
});
