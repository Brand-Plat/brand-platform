// G-020 (T0-171): the Spectral ruleset holds the OpenAPI document to the names of ADR-0030.
// Run: node --test tests/openapi/spectral.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { it } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FIXTURE = 'tests/fixtures/openapi-naming/snake-case-property.json';
const manifest = createRequire(import.meta.url).resolve('@stoplight/spectral-cli/package.json');
const spectral = path.join(path.dirname(manifest), JSON.parse(readFileSync(manifest, 'utf8')).bin.spectral);

function lint(file) {
  const run = spawnSync(process.execPath, [spectral, 'lint', file, '--ruleset', 'tools/lint/spectral.naming.yaml', '--format', 'json', '--quiet'], { cwd: ROOT, encoding: 'utf8' });
  assert.match(run.stdout, /^\[/, run.stderr);
  const errors = JSON.parse(run.stdout).filter(({ severity }) => severity === 0);
  return { status: run.status, errors: errors.map(({ code, path: place }) => `${code} ${place.join('.')}`) };
}

it('the committed document passes', () => {
  assert.deepEqual(lint('packages/contracts/openapi/openapi.json'), { status: 0, errors: [] });
});

it('a snake_case property fails on the naming rule', () => {
  assert.deepEqual(lint(FIXTURE), { status: 1, errors: ['naming-property-camel-case components.schemas.BagLine.properties.line_id'] });
});

it('the same document with a camelCase property passes', (t) => {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'spectral-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = path.join(folder, 'camel-case.json');
  writeFileSync(file, readFileSync(path.join(ROOT, FIXTURE), 'utf8').replaceAll('line_id', 'lineId'));

  assert.deepEqual(lint(file), { status: 0, errors: [] });
});
