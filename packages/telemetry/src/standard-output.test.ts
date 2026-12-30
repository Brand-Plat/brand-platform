import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { describe, expect, it, vi } from 'vitest';

// these tests start processes, which takes more than the default 5 seconds on a busy machine (T0-172)
vi.setConfig({ testTimeout: 20_000 });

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
  return promisify(execFile)(process.execPath, ['--input-type=module', '-e', program, entry], { timeout: 18_000 });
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

  it('is shared by every start in one process, so exit listeners do not pile up', async () => {
    const { stdout, stderr } = await child(
      '',
      `const { startTelemetry: again } = await import(process.argv[1]);
      for (let start = 0; start < 12; start += 1)
        again(${JSON.stringify({ ...service, vocabulary })}).logger('orders').info({ event: 'order.placed' });
      real(2, String(process.listenerCount('exit')));`,
    );
    expect(stdout.trim().split('\n')).toHaveLength(12);
    expect(stderr).toBe('1');
  });

  it('a fatal line is written at once, with the lines before it', async () => {
    const { stderr } = await child(
      "let kept = ''; fs.write = () => {}; fs.writeSync = (_, bytes) => { kept += bytes; return bytes.length; };",
      `log.info({ event: 'order.placed' }); log.info({ event: 'order.paid' }); log.fatal({ event: 'order.failed' });
      real(2, kept);`,
    );
    expect(stderr.match(/order\.\w+/g)).toEqual(['order.paid', 'order.failed']);
  });

  it.each([
    ['whole batches', 'bytes.length', 'info'],
    ['parts of batches', '65536', 'info'],
    ['fatal lines', 'bytes.length', 'fatal'],
  ])('goes on after more than the bound has passed through in %s', async (_, most, level) => {
    const { stderr } = await child(
      `let ends = 0;
      const count = (bytes) => { for (const byte of bytes) if (byte === 10) ends += 1; return bytes.length; };
      fs.write = (_, bytes, done) => setImmediate(() => done(null, count(bytes.subarray(0, ${most}))));
      fs.writeSync = (_, bytes) => count(bytes);`,
      `const list = Array.from({ length: 50 }, () => '${requestId}');
      for (let turn = 1; turn <= 12; turn += 1) {
        for (let line = 1; line < 500; line += 1) log.info({ event: 'order.placed', list });
        log.${level}({ event: 'order.placed', list });
        for (let wait = 0; wait < 100 && ends < turn * 500; wait += 1) await new Promise(setImmediate);
      }
      process.on('exit', () => real(2, String(ends)));`,
    );
    expect(Number(stderr)).toBe(6000);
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

  it('lines flow again once the disk has room', async () => {
    const { stdout } = await child(
      `const write = fs.write; ${fullDisk}`,
      `log.info({ event: 'order.placed', count: 1 });
      setTimeout(() => { fs.write = write; log.info({ event: 'order.placed', count: 2 }); }, 50);`,
    );
    expect(JSON.parse(stdout)).toMatchObject({ count: 2 });
  });
});

describe('a standard output that is busy', () => {
  const busy = "const busy = () => Object.assign(new Error('busy'), { code: 'EAGAIN' });";
  const twoLines = "log.info({ event: 'order.placed', count: 1 }); log.info({ event: 'order.placed', count: 2 });";
  const countsIn = (stdout: string) => stdout.match(/(?<="count":)\d+/g) ?? [];

  it.each([
    ['for a moment', 'process.exit(0);'],
    ['for a moment, with nothing else to do', ''],
  ])('%s, still gets every line at exit', async (_, end) => {
    const { stdout } = await child(
      `${busy} let left = 2;
      fs.write = (...args) => setImmediate(args.at(-1), busy());
      fs.writeSync = (fd, bytes) => { if (left-- > 0) throw busy(); return real(fd, bytes.subarray(0, 100)); };`,
      `${twoLines} setImmediate(() => { ${end} });`,
    );
    expect(countsIn(stdout)).toEqual(['1', '2']);
  });

  it('for good, does not keep the process from ending', async () => {
    const { stdout } = await child(
      `${busy} fs.write = (...args) => setImmediate(args.at(-1), busy()); fs.writeSync = () => { throw busy(); };`,
      twoLines,
    );
    expect(stdout).toBe('');
  });

  it('for long, keeps no more than the bound', async () => {
    const { stderr } = await child(
      `${busy} let largest = 0; let tries = 0; let more;
      const running = setInterval(() => {}, 1000);
      fs.writeSync = (_, bytes) => bytes.length;
      fs.write = (_, bytes, done) => {
        largest = Math.max(largest, bytes.length);
        tries += 1;
        if (tries === 4) { real(2, String(largest)); process.exit(0); }
        setImmediate(() => { more(tries === 1 ? 5000 : 1000); done(busy()); });
      };`,
      `const list = Array.from({ length: 50 }, () => '${requestId}');
      more = (lines) => { for (let line = 0; line < lines; line += 1) log.info({ event: 'order.placed', list }); };
      more(1);`,
    );
    expect(Number(stderr)).toBeGreaterThan(7 * 1024 * 1024);
    expect(Number(stderr)).toBeLessThan(9 * 1024 * 1024);
  });

  it('and takes a part at a time, loses nothing while the process runs', async () => {
    const { stdout } = await child(
      `${busy} const write = fs.write; const running = setInterval(() => {}, 1000); let calls = 0; let ends = 0;
      fs.writeSync = (_, bytes) => bytes.length;
      fs.write = (fd, bytes, done) => {
        calls += 1;
        if (calls % 2) return setImmediate(done, busy(), 0);
        const part = bytes.subarray(0, 100);
        if (part.includes(10)) ends += 1;
        if (ends === 2) clearInterval(running);
        write(fd, part, done);
      };`,
      twoLines,
    );
    expect(countsIn(stdout)).toEqual(['1', '2']);
  });
});

describe('more than the bound that failed or was refused', () => {
  const list = `Array.from({ length: 50 }, () => '${requestId}')`;
  /** 12 turns of 500 lines are about 12 MB, and the last line is larger than any room a leak could leave (R-OBS-006). */
  const turns = (level: string, afterwards: string) => `
    const list = ${list};
    for (let turn = 1; turn <= 12; turn += 1) {
      for (let line = 1; line < 500; line += 1) log.info({ event: 'order.placed', list });
      log.${level}({ event: 'order.placed', list });
      await settled(turn);
    }
    ${afterwards}
  `;

  it.each(['info', 'fatal'])('does not count once the disk has room again, after %s lines', async (level) => {
    const { stderr } = await child(
      `let isFull = true; let kept = '';
      const full = () => Object.assign(new Error('full'), { code: 'ENOSPC' });
      fs.write = (_, bytes, done) => setImmediate(() => {
        if (isFull) return done(full());
        kept += bytes;
        done(null, bytes.length);
      });
      fs.writeSync = (_, bytes) => { if (isFull) throw full(); kept += bytes; return bytes.length; };
      const settled = async () => { for (let wait = 0; wait < 5; wait += 1) await new Promise(setImmediate); };`,
      turns(
        level,
        `isFull = false;
        log.info({ event: 'order.paid', list, more: list, most: list });
        process.on('exit', () => real(2, String(kept.includes('order.paid'))));`,
      ),
    );
    expect(stderr).toBe('true');
  });

  it('is written in full by a pipe that refuses every large batch once', async () => {
    const { stderr } = await child(
      `let ends = 0; let isRefused = false;
      const running = setInterval(() => {}, 1000);
      const count = (bytes) => { for (const byte of bytes) if (byte === 10) ends += 1; return bytes.length; };
      fs.writeSync = (_, bytes) => count(bytes);
      fs.write = (_, bytes, done) => setImmediate(() => {
        isRefused = bytes.length > 100_000 && !isRefused;
        if (isRefused) return done(Object.assign(new Error('busy'), { code: 'EAGAIN' }));
        done(null, count(bytes));
      });
      const settled = async (turn) => {
        for (let wait = 0; wait < 30 && ends < turn * 500; wait += 1) await new Promise((go) => setTimeout(go, 10));
      };`,
      turns('info', "clearInterval(running); process.on('exit', () => real(2, String(ends)));"),
    );
    expect(Number(stderr)).toBe(6000);
  });
});
