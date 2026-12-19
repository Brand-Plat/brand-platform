// The coverage floors of ADR-0032 Decision 7 live in one file and take the strict zone from the ESLint config.
// Run: node --test tests/test-stack/thresholds.test.mjs (after pnpm install).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const load = (rel) => import(pathToFileURL(join(ROOT, rel)).href);

test('G-034: every strictZone glob has the 95/90 floor, packages and server modules 85/75, other app code 70/60', async () => {
  const { strictZone } = await load('tools/lint/eslint.strict.mjs');
  const { coverageThresholds } = await load('tools/test/coverage-thresholds.mjs');
  const expected = {
    ...Object.fromEntries(strictZone.map((glob) => [glob, { lines: 95, branches: 90 }])),
    'packages/**': { lines: 85, branches: 75 },
    'apps/server/src/modules/**': { lines: 85, branches: 75 },
    'apps/**': { lines: 70, branches: 60 },
  };
  assert.deepEqual(coverageThresholds, expected);
  // the zone is imported, never copied: no strict-zone glob is written in the floor file itself
  const source = readFileSync(join(ROOT, 'tools/test/coverage-thresholds.mjs'), 'utf8');
  for (const glob of strictZone) assert.ok(!source.includes(glob), `${glob} is written out by hand in coverage-thresholds.mjs`);
  assert.match(source, /import \{ strictZone \} from '\.\.\/lint\/eslint\.strict\.mjs'/);
});
