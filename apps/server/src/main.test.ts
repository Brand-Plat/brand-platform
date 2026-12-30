import { createServer } from 'node:net';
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

it('an invalid environment ends the process with 1 and names the variable', async () => {
  const server = startProcess('../src/main.ts', { RELEASE_ID: '' });

  expect(await server.exited).toBe(1);
  expect(server.output()).toContain('RELEASE_ID is missing');
}, 20_000);
