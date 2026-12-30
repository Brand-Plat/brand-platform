import { connect, createServer } from 'node:net';
import { expect, it } from 'vitest';
import { freePort, signalNote, startProcess } from '../test/run-http.ts';

it(`the HTTP entrypoint boots, serves both health routes and exits 0${signalNote}`, async () => {
  const port = await freePort();
  const server = startProcess('../src/main.ts', { HTTP_PORT: String(port) });
  await server.says('"event":"server.started"');

  const live = await fetch(`http://127.0.0.1:${port}/api/health/live`);
  const ready = await fetch(`http://127.0.0.1:${port}/api/health/ready`);
  server.signal('SIGTERM');

  expect([live.status, await live.json()]).toEqual([200, { status: 'OK' }]);
  expect([ready.status, await ready.json()]).toEqual([200, { status: 'OK', checks: [] }]);
  expect(await server.exited).toBe(0);
  expect(server.output()).toContain('"event":"server.stopped"');
}, 20_000);

it(`TM-013: a real request is logged by its template, and nothing of its address is printed${signalNote}`, async () => {
  const port = await freePort();
  const server = startProcess('../src/main.ts', { HTTP_PORT: String(port) });
  await server.says('"event":"server.started"');

  const known = await fetch(`http://127.0.0.1:${port}/api/health/live?word=planted-query`);
  const unknown = await fetch(`http://127.0.0.1:${port}/api/planted-path?word=planted-query`);
  await Promise.all([known.text(), unknown.text()]);
  server.signal('SIGTERM');

  expect([known.status, unknown.status, await server.exited]).toEqual([422, 404, 0]);
  expect(server.output()).toContain('"http.route":"/api/health/live"');
  expect(server.output().match(/"event":"http.request.completed"/g)).toHaveLength(2);
  expect(server.output()).not.toMatch(/planted-(?:path|query)/);
}, 20_000);

it(`listens on the configured address only${signalNote}`, async () => {
  const port = await freePort();
  const server = startProcess('../src/main.ts', { HTTP_PORT: String(port), HTTP_HOST: '127.0.0.1' });
  await server.says('"event":"server.started"');
  const onOtherLoopback = await new Promise<boolean>((resolve) => {
    const socket = connect(port, '::1');
    socket.once('connect', () => resolve(true)).once('error', () => resolve(false));
    socket.once('connect', () => socket.destroy());
  });
  server.signal('SIGTERM');

  expect(onOtherLoopback).toBe(false);
  expect(await server.exited).toBe(0);
}, 20_000);

it('a port in use ends the process with 1 and a scrubbed line', async () => {
  const taken = createServer();
  const port = await freePort();
  await new Promise<void>((resolve) => taken.listen(port, '127.0.0.1', resolve));
  const server = startProcess('../src/main.ts', { HTTP_PORT: String(port) });

  expect(await server.exited).toBe(1);
  expect(server.output()).toContain('"event":"server.start.failed"');
  expect(server.output()).toContain('EADDRINUSE');
  expect(server.output()).not.toContain('address already in use');
  taken.close();
}, 20_000);

it('a port in use closes every resource that was already open', async () => {
  const taken = createServer();
  const port = await freePort();
  await new Promise<void>((resolve) => taken.listen(port, '127.0.0.1', resolve));
  const server = startProcess('run-http.ts', { HTTP_PORT: String(port), CLOSE_MS: '0', TIMEOUT_MS: '5000' });

  expect(await server.exited).toBe(1);
  expect(server.output().match(/(?:open|close) \w+/g)).toEqual([
    'open first',
    'open second',
    'open third',
    'close third',
    'close second',
    'close first',
  ]);
  taken.close();
}, 20_000);

it('an invalid environment ends the process with 1 and names the variable', async () => {
  const server = startProcess('../src/main.ts', { RELEASE_ID: '' });

  expect(await server.exited).toBe(1);
  expect(server.output()).toContain('RELEASE_ID is missing');
}, 20_000);
