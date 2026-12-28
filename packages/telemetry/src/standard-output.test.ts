import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

const service = { service: 'server', env: 'ci', releaseId: '2026.12.28.1+3073591' };
const vocabulary: string[] = [];
const requestId = '0197b2c4-7a10-7c3e-9d11-9112345678ab';
const entry = new URL('./index.ts', import.meta.url).href;
const child = (setup: string, lines: string) => {
  const program = `
    import fs from 'node:fs';
    const real = fs.writeSync;
    ${setup}
    const { startTelemetry } = await import(process.argv[1]);
    const log = startTelemetry(${JSON.stringify({ ...service, vocabulary })}).logger('orders');
    ${lines}
  `;
  return promisify(execFile)(process.execPath, ['--input-type=module', '-e', program, entry]);
};

describe('the log on standard output', () => {
  it('every line is written before the process ends', async () => {
    const { stdout } = await child(
      '',
      "for (let count = 0; count < 2000; count += 1) log.info({ event: 'order.placed', count }); process.exit(0);",
    );
    const counts = stdout
      .trim()
      .split('\n')
      .map((line) => (JSON.parse(line) as { count: number }).count);
    expect(counts).toEqual(Array.from({ length: 2000 }, (_, count) => count));
  });

  it('a reader that stalls costs lines, not memory or time', async () => {
    const { stderr } = await child(
      'let kept = 0; fs.write = () => {}; fs.writeSync = (_, bytes) => { kept += bytes.length; return bytes.length; };',
      `const list = Array.from({ length: 50 }, () => '${requestId}');
      for (let count = 0; count < 6000; count += 1) log.info({ event: 'order.placed', list });
      process.on('exit', () => real(2, String(kept)));`,
    );
    expect(Number(stderr)).toBeGreaterThan(1024 * 1024);
    expect(Number(stderr)).toBeLessThan(9 * 1024 * 1024);
  });
});

describe('a standard output that fails', () => {
  const fullDisk = `
    const full = () => Object.assign(new Error('full'), { code: 'ENOSPC' });
    fs.write = (...args) => setImmediate(args.at(-1), full());
    fs.writeSync = () => { throw full(); };
  `;

  it('a full disk costs lines, and the process works on and ends', async () => {
    const { stderr } = await child(
      fullDisk,
      `log.info({ event: 'order.placed' });
      log.fatal({ event: 'order.failed' });
      setTimeout(() => { log.info({ event: 'order.placed' }); real(2, 'alive'); process.exit(0); }, 50);`,
    );
    expect(stderr).toBe('alive');
  });

  const busyAtExit = (times: number) => `
    let left = ${times};
    fs.write = () => {};
    fs.writeSync = (fd, bytes) => {
      if (left-- > 0) throw Object.assign(new Error('busy'), { code: 'EAGAIN' });
      return real(fd, bytes);
    };
  `;

  it.each([
    ['is busy for a moment gets its last lines', 2, 'order.failed'],
    ['stays busy does not keep the process from ending', 1000, ''],
  ])('a pipe that %s', async (_, times, kept) => {
    const { stdout } = await child(
      busyAtExit(times),
      "log.info({ event: 'order.placed' }); log.warn({ event: 'order.failed' }); process.exit(0);",
    );
    expect(/order\.failed/.exec(stdout)?.[0] ?? '').toBe(kept);
  });

  it('lines flow again once the disk has room', async () => {
    const { stdout } = await child(
      `const write = fs.write; ${fullDisk}`,
      `log.info({ event: 'order.placed', count: 1 });
      setTimeout(() => { fs.write = write; log.info({ event: 'order.placed', count: 2 }); }, 50);`,
    );
    expect(JSON.parse(stdout)).toMatchObject({ count: 2 });
  });

  it('a slow pipe that takes a part at a time loses nothing', async () => {
    const { stdout } = await child(
      `const write = fs.write; let calls = 0;
      fs.write = (fd, bytes, done) => {
        calls += 1;
        if (calls % 2) return setImmediate(done, Object.assign(new Error('busy'), { code: 'EAGAIN' }), 0);
        write(fd, bytes.subarray(0, 100), done);
      };`,
      "log.info({ event: 'order.placed', count: 1 }); log.info({ event: 'order.placed', count: 2 });",
    );
    const lines = stdout.trim().split('\n');
    expect(lines.map((line) => (JSON.parse(line) as { count: number }).count)).toEqual([1, 2]);
  });
});
