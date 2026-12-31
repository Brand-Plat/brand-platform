// G-032: how the PostgreSQL harness starts and what it says when it cannot (packages/test-support/src/postgres/server.ts).
// `pnpm test:int` fails with a message that names Docker when Testcontainers itself finds none, so an update that changes
// the error Testcontainers throws fails here. These are not in a server.test.ts beside the code, because
// `pnpm test -- server`, which means apps/server, would run that file too (tests/test-stack/pnpm-test.test.mjs).
// Run: node --test tests/test-stack/docker-missing.test.mjs (after pnpm install; needs no Docker).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { POSTGRES_IMAGE, startPostgres } from '../../packages/test-support/src/postgres/server.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SERVER = pathToFileURL(join(ROOT, 'packages/test-support/src/postgres/server.ts')).href;
// the unknown platform keeps Testcontainers from trying this machine's own Docker, and is read when it is imported (T0-148)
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

const failureOf = (error) => startPostgres([], () => Promise.reject(error)).then(() => assert.fail('it started'), (failure) => failure);

test('G-032: a missing Docker is named', async () => {
  const missing = new Error('Could not find a working container runtime strategy');

  const failure = await failureOf(missing);

  assert.match(failure.message, /pnpm test:int needs Docker running/);
  assert.equal(failure.cause, missing);
});

test('G-032: another start error keeps its cause', async () => {
  const other = new Error('manifest unknown');

  const failure = await failureOf(other);

  assert.equal(failure.cause, other);
  assert.doesNotMatch(failure.message, /Docker/);
});

test('G-032: a failure after PostgreSQL started keeps its own error and stops the container', async () => {
  let stops = 0;
  const container = { getHost: () => '127.0.0.1', getMappedPort: () => 1, stop: async () => { stops += 1; } };

  await assert.rejects(startPostgres([], async () => container), (failure) => {
    assert.equal(failure.code, 'ECONNREFUSED');
    assert.doesNotMatch(failure.message, /Docker/);
    return true;
  });
  assert.equal(stops, 1);
});

test('G-032: a container that cannot be stopped does not hide why PostgreSQL did not start', async () => {
  const noPort = new Error('mapped port missing');
  const noStop = new Error('stop failed');
  const container = { getHost: () => '127.0.0.1', getMappedPort: () => { throw noPort; }, stop: () => Promise.reject(noStop) };

  await assert.rejects(startPostgres([], async () => container), (failure) => {
    assert.equal(failure.cause, noPort);
    assert.deepEqual(failure.errors, [noPort, noStop]);
    assert.doesNotMatch(failure.message, /Docker/);
    return true;
  });
});

test('G-032: a server that accepts a connection and never answers is given up on', { timeout: 30_000 }, async (t) => {
  const sockets = [];
  const silent = createServer((socket) => sockets.push(socket)).listen(0, '127.0.0.1');
  t.after(() => { for (const socket of sockets) socket.destroy(); silent.close(); });
  await once(silent, 'listening');
  const container = { getHost: () => '127.0.0.1', getMappedPort: () => silent.address().port, stop: async () => {} };

  await assert.rejects(startPostgres([], async () => container), /timeout/);
});

test('G-032: the image is pinned by digest', () => {
  assert.match(POSTGRES_IMAGE, /^postgres@sha256:[0-9a-f]{64}$/);
});
