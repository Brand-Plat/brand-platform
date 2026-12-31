// G-032: `pnpm test:int` fails with a message that names Docker when Testcontainers itself finds none, so an update that
// changes the error Testcontainers throws fails here. The unknown platform stops it from trying this machine's own
// Docker, and must be set before testcontainers is imported.
// Run: node --test tests/test-stack/docker-missing.test.mjs (after pnpm install; needs no Docker).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SERVER = pathToFileURL(join(ROOT, 'packages/test-support/src/postgres/server.ts')).href;
const CHILD = `Object.defineProperty(process, 'platform', { value: 'unknown' });
const { startPostgres } = await import(${JSON.stringify(SERVER)});
await startPostgres([]);
`;

test('G-032: without Docker the harness says that it needs Docker', () => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(DOCKER|TESTCONTAINERS)_/i.test(name)));

  const r = spawnSync(process.execPath, ['--input-type=module', '-e', CHILD], {
    cwd: ROOT, encoding: 'utf8', timeout: 60_000, env: { ...env, DOCKER_HOST: 'tcp://127.0.0.1:1' } });

  assert.equal(r.error, undefined, 'it fails at once and does not wait for Docker');
  assert.notEqual(r.status, 0, r.stdout);
  assert.match(r.stderr, /pnpm test:int needs Docker running/);
});
