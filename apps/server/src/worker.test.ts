import { afterEach, describe, expect, it } from 'vitest';
import { freePort, signalNote, startProcess } from '../test/run-http.ts';

const running: { kill(): void }[] = [];
afterEach(() => {
  for (const worker of running.splice(0)) worker.kill();
});

function start(file: string, env: Record<string, string>) {
  const worker = startProcess(file, env);
  running.push(worker);
  const lines = () =>
    worker
      .output()
      .split('\n')
      .filter((line) => line.startsWith('{'))
      .map((line) => JSON.parse(line) as Record<string, unknown>);
  return { ...worker, lines, line: (event: string) => lines().find((line) => line.event === event) };
}

describe(`the worker process${signalNote}`, () => {
  it('runs a job and stops on SIGTERM', async () => {
    const worker = start('run-worker.ts', { TIMEOUT_MS: '5000' });
    await worker.says('"event":"example.job.running"');
    await worker.says('"event":"worker.job.failing.completed"');
    worker.signal('SIGTERM');

    expect(await worker.exited).toBe(0);
    expect(worker.line('example.job.running')).toMatchObject({
      requestId: null,
      traceId: expect.stringMatching(/^[0-9a-f]{32}$/),
    });
    expect(worker.output().match(/listeners \d+|job finished|close \w+/g)).toEqual([
      'listeners 0',
      'job finished',
      'close third',
      'close second',
      'close first',
    ]);
  }, 20_000);

  it('logs one line for each job that ends, with its outcome and duration', async () => {
    const worker = start('run-worker.ts', { TIMEOUT_MS: '5000' });
    await worker.says('"event":"worker.job.failing.completed"');
    worker.signal('SIGTERM');
    await worker.exited;

    const shared = {
      requestId: null,
      traceId: expect.stringMatching(/^[0-9a-f]{32}$/),
      durationMs: expect.any(Number),
    };
    expect(worker.lines().filter(({ event }) => String(event).startsWith('worker.job.'))).toMatchObject([
      { ...shared, event: 'worker.job.failing.completed', level: 'error', succeeded: false, error: { type: 'Error' } },
      { ...shared, event: 'worker.job.example.completed', level: 'info', succeeded: true },
    ]);
    expect(worker.output()).not.toContain('planted job failure');
  }, 20_000);

  it('exits 1 when a job ignores the signal', async () => {
    const worker = start('run-worker.ts', { TIMEOUT_MS: '300', IGNORE_SIGNAL: '1' });
    await worker.says('"event":"example.job.running"');
    worker.signal('SIGTERM');

    expect(await worker.exited).toBe(1);
    expect(worker.output()).not.toContain('close third');
  }, 20_000);

  it('the real entrypoint boots and stops', async () => {
    const port = await freePort();
    const worker = start('../src/worker.ts', { HTTP_PORT: String(port) });
    await worker.says('"event":"worker.started"');

    await expect(fetch(`http://127.0.0.1:${port}/api/health/live`)).rejects.toThrow();
    worker.signal('SIGTERM');
    expect(await worker.exited).toBe(0);
    expect(worker.line('worker.started')).toMatchObject({ service: 'worker', requestId: null });
    expect(worker.line('worker.stopped')).toMatchObject({ service: 'worker', requestId: null });
  }, 20_000);
});
