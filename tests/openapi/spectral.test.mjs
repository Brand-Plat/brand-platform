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

function lintChanged(t, change) {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'spectral-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const document = JSON.parse(readFileSync(path.join(ROOT, FIXTURE), 'utf8').replaceAll('line_id', 'lineId'));
  change(document);
  const file = path.join(folder, 'changed.json');
  writeFileSync(file, JSON.stringify(document));
  return lint(file);
}

it('the same document with a camelCase property passes', (t) => {
  assert.deepEqual(lintChanged(t, () => undefined), { status: 0, errors: [] });
});

it('each other naming rule and the OpenAPI rules report an error', (t) => {
  const { status, errors } = lintChanged(t, ({ info, paths, components }) => {
    paths['/bag_lines'] = { get: { operationId: 'ListLines', parameters: [{ in: 'query', name: 'page_size', schema: { type: 'integer' } }], responses: { 200: { description: 'x' } } } };
    components.schemas.Bag.properties.status.enum = ['open'];
    components.schemas.Bag.properties.kind = { type: 'string', const: 'gift' };
    delete info.version;
  });

  assert.equal(status, 1);
  assert.deepEqual(errors.sort(), [
    'naming-enum-upper-snake components.schemas.Bag.properties.kind.const',
    'naming-enum-upper-snake components.schemas.Bag.properties.status.enum.0',
    'naming-operation-id-camel-case paths./bag_lines.get.operationId',
    'naming-parameter-camel-case paths./bag_lines.get.parameters.0.name',
    'naming-path-kebab-case paths./bag_lines',
    'oas3-schema info',
  ]);
});
