import { connect } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { freePort, signalNote, startProcess } from '../test/run-http.ts';

const running: { kill(): void }[] = [];
afterEach(() => {
  for (const server of running.splice(0)) server.kill();
});

const defaults = { ANSWER_MS: '300', CLOSE_MS: '0', TIMEOUT_MS: '5000' };

async function start(options: Partial<typeof defaults> & { FAIL_CLOSE?: string; CRASH?: string } = {}) {
  const port = await freePort();
  const server = startProcess('run-http.ts', { ...defaults, ...options, HTTP_PORT: String(port) });
  running.push(server);
  await server.says('"event":"server.started"');
  const request = () => fetch(`http://127.0.0.1:${port}/api/me`).then((answer) => answer.status);
  return { ...server, port, request };
}

const printed = (output: string) => output.split('\n').filter((line) => /^(?:open|close|request) /.test(line));

describe(`stopping the HTTP process${signalNote}`, () => {
  it('SIGTERM drains the request in flight, then closes resources in reverse order', async () => {
    const server = await start();
    const answer = server.request();
    await server.says('request started');
    server.signal('SIGTERM');

    expect(await answer).toBe(500);
    expect(await server.exited).toBe(0);
    expect(printed(server.output())).toEqual([
      'open first',
      'open second',
      'open third',
      'request started',
      'request answered',
      'close third',
      'close second',
      'close first',
    ]);
  }, 20_000);

  it('SIGINT stops it the same way', async () => {
    const server = await start();
    server.signal('SIGINT');

    expect(await server.exited).toBe(0);
    expect(printed(server.output()).slice(3)).toEqual(['close third', 'close second', 'close first']);
  }, 20_000);
});

describe(`a signal at another moment${signalNote}`, () => {
  it('a second signal does not stop it again', async () => {
    const server = await start({ ANSWER_MS: '700' });
    const answer = server.request();
    await server.says('request started');
    server.signal('SIGTERM');
    await server.says('"event":"server.stopping"');
    server.signal('SIGINT');

    expect(await answer).toBe(500);
    expect(await server.exited).toBe(0);
    expect(server.output().match(/"event":"server.stopping"/g)).toHaveLength(1);
    expect(printed(server.output()).slice(5)).toEqual(['close third', 'close second', 'close first']);
  }, 20_000);

  it('a signal while it is still starting stops it once it has started', async () => {
    const env = { ...defaults, OPEN_MS: '700', HTTP_PORT: String(await freePort()) };
    const server = startProcess('run-http.ts', env);
    running.push(server);
    await server.says('open second');
    server.signal('SIGTERM');

    expect(await server.exited).toBe(0);
    expect(printed(server.output()).slice(2)).toEqual(['open third', 'close third', 'close second', 'close first']);
  }, 20_000);
});

const openWith = async (port: number, text: string) => {
  const socket = connect(port, '127.0.0.1');
  socket.on('error', () => undefined);
  await new Promise<void>((resolve) => socket.once('connect', resolve));
  await new Promise<void>((resolve) => socket.write(text, () => resolve()));
};

const ALIVE = 'GET /api/health/live HTTP/1.1\r\nHost: x\r\n';

describe(`TM-024: a client that never finishes its request does not hold the stop${signalNote}`, () => {
  it.each([
    ['half a header', ALIVE],
    [
      'half a body',
      'POST /api/me HTTP/1.1\r\nHost: x\r\ncontent-type: application/json\r\ncontent-length: 50\r\n\r\n{"a":',
    ],
    ['half of a second header', `${ALIVE}\r\n${ALIVE}`],
  ])(
    '%s',
    async (_, text) => {
      const server = await start();
      await openWith(server.port, text);
      // an answer to a later connection shows that the server has read the one before it (TM-024)
      await fetch(`http://127.0.0.1:${server.port}/api/health/live`);
      server.signal('SIGTERM');

      expect(await server.exited).toBe(0);
      expect(printed(server.output()).slice(3)).toEqual(['close third', 'close second', 'close first']);
    },
    20_000,
  );
});

describe('an error nothing caught', () => {
  it.each(['throw', 'reject'])(
    'ends the process with 1 and a line without its message: %s',
    async (crash) => {
      const server = await start({ CRASH: crash, ANSWER_MS: '-1' });
      const answer = server.request().catch(() => 'cut off');

      expect(await server.exited).toBe(1);
      expect(await answer).toBe('cut off');
      expect(server.output()).toContain('"event":"server.crashed"');
      expect(server.output()).not.toContain('planted crash');
    },
    20_000,
  );
});

describe(`a stop that fails${signalNote}`, () => {
  it('exits 1 when a request outlasts the timeout', async () => {
    const server = await start({ ANSWER_MS: '-1', TIMEOUT_MS: '300' });
    const answer = server.request().catch(() => 'cut off');
    await server.says('request started');
    server.signal('SIGTERM');

    expect(await server.exited).toBe(1);
    expect(await answer).toBe('cut off');
    expect(server.output()).toContain('"event":"server.stop.timedout"');
    expect(server.output()).not.toContain('close third');
  }, 20_000);

  it('exits 1 when a resource never closes', async () => {
    const server = await start({ CLOSE_MS: '-1', TIMEOUT_MS: '300' });
    server.signal('SIGTERM');

    expect(await server.exited).toBe(1);
    expect(server.output()).toContain('"event":"server.stop.timedout"');
  }, 20_000);

  it('gives up after 10 seconds when no other timeout is set', async () => {
    const server = await start({ CLOSE_MS: '-1', TIMEOUT_MS: '' });
    server.signal('SIGTERM');

    expect(await server.exited).toBe(1);
    expect(server.output()).toMatch(/"event":"server.stop.timedout".*"timeoutMs":10000\b/);
  }, 30_000);

  it('exits 1 when a resource fails to close, and still closes the others', async () => {
    const server = await start({ FAIL_CLOSE: 'second' });
    server.signal('SIGTERM');

    expect(await server.exited).toBe(1);
    expect(printed(server.output()).slice(3)).toEqual(['close third', 'close first']);
    expect(server.output()).not.toContain('planted close failure');
  }, 20_000);
});
