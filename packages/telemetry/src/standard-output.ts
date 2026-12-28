import fs from 'node:fs';

const STDOUT = 1;
const MAX_WAITING_BYTES = 8 * 1024 * 1024;
const RETRY_MS = 50;
const MAX_RETRIES_AT_EXIT = 20;

const isBusy = (error: unknown) => error instanceof Error && 'code' in error && error.code === 'EAGAIN';
const pause = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, RETRY_MS);

/**
 * Writes log lines to standard output without holding up the caller (R-OBS-006). Lines wait while one write runs, and
 * are dropped when the write fails or when too many bytes wait, those being written included. pino's own stream retries a full disk for ever at exit.
 */
export class StandardOutput {
  #waiting: Buffer[] = [];
  #bytes = 0;
  #writing = false;

  constructor() {
    process.on('exit', () => this.flushSync());
  }

  write(line: string): void {
    const bytes = Buffer.from(line);
    if (this.#bytes + bytes.length > MAX_WAITING_BYTES) return;
    this.#waiting.push(bytes);
    this.#bytes += bytes.length;
    this.#next();
  }

  /** Writes out what waits, at exit and after a fatal line, and gives up when it cannot (R-OPS-011). */
  flushSync(): void {
    let rest = this.#take();
    this.#bytes -= rest.length;
    for (let retries = 0; rest.length > 0 && retries < MAX_RETRIES_AT_EXIT; ) {
      try {
        rest = rest.subarray(fs.writeSync(STDOUT, rest));
      } catch (error) {
        if (!isBusy(error)) return;
        retries += 1;
        pause();
      }
    }
  }

  #take(): Buffer {
    const all = Buffer.concat(this.#waiting);
    this.#waiting = [];
    return all;
  }

  #next(): void {
    if (this.#writing || this.#waiting.length === 0) return;
    this.#writing = true;
    this.#send(this.#take());
  }

  /** Puts the bytes back first in line, so that an exit before the retry still writes them (R-OPS-011). */
  #retry(bytes: Buffer): void {
    this.#waiting.unshift(bytes);
    setTimeout(() => {
      this.#writing = false;
      this.#next();
    }, RETRY_MS).unref();
  }

  #send(bytes: Buffer): void {
    fs.write(STDOUT, bytes, (error, written) => {
      if (isBusy(error)) {
        this.#retry(bytes);
      } else if (!error && written < bytes.length) {
        this.#bytes -= written;
        this.#send(bytes.subarray(written));
      } else {
        this.#bytes -= bytes.length;
        this.#writing = false;
        this.#next();
      }
    });
  }
}
