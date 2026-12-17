// The processes a factory run starts, and how it stops them (factory/DECISIONS.md item 5). `pnpm factory stop` asks
// the run's own process to stop: it ends every process it started, with their children, and starts no new one, so the
// run pauses where it was. Nothing is ended by name or by a process id read from a file.
import { spawn, spawnSync } from 'node:child_process';

const live = new Set();
let stopping = false;

/** Thrown instead of starting anything once a stop was asked for. */
export class StopRequested extends Error {
  constructor() {
    super('a stop was requested');
    this.name = 'StopRequested';
  }
}

export const stopRequested = () => stopping;

/** Ends a process and everything it started; child.kill() alone leaves a shell's or an agent's children running. */
export function killTree(child) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    return;
  }
  try {
    process.kill(-child.pid, 'SIGKILL'); // the group startProcess() made it lead
  } catch {
    child.kill('SIGKILL');
  }
}

/** Starts a process the run can stop with its children. Throws StopRequested once a stop was asked for. */
export function startProcess(command, args, options) {
  if (stopping) throw new StopRequested();
  // on Linux and macOS it leads a process group of its own, so its children can be ended with it
  const child = spawn(command, args, { windowsHide: true, ...options, detached: process.platform !== 'win32' });
  live.add(child);
  const gone = () => live.delete(child);
  child.on('error', gone);
  child.on('close', gone);
  return child;
}

/** Ends what the run started and refuses to start more. */
export function stopAll() {
  stopping = true;
  for (const child of live) killTree(child);
}

/** For tests: a later case starts with no stop asked for. */
export function resetStop() {
  stopping = false;
}

/** Waits `ms`, or throws as soon as a stop is asked for. */
export async function sleep(ms) {
  const until = Date.now() + ms;
  for (;;) {
    if (stopping) throw new StopRequested();
    const left = until - Date.now();
    if (left <= 0) return;
    await new Promise((r) => setTimeout(r, Math.min(left, 500)));
  }
}

/**
 * Runs a command and collects its output. It rejects only with StopRequested: a command that a stop ended has no result,
 * so nobody reads it as a failure. With `timeoutMs`, a command still running then is ended and marked `timedOut`.
 */
export async function run(command, args, { cwd, env, input, timeoutMs, windowsVerbatimArguments } = {}) {
  const child = startProcess(command, args, { cwd, env: env ?? process.env, windowsVerbatimArguments });
  return new Promise((resolve, reject) => {
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = timeoutMs
      ? setTimeout(() => {
          timedOut = true;
          killTree(child);
        }, timeoutMs)
      : null;
    const done = (result) => {
      if (timer) clearTimeout(timer);
      if (stopping && result.code !== 0) return reject(new StopRequested());
      resolve(timedOut ? { ...result, timedOut } : result);
    };
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', (e) => done({ code: -1, stdout, stderr: e.message }));
    child.on('close', (code) => done({ code: code ?? -1, stdout, stderr }));
    child.stdin.on('error', () => {}); // it ended before reading its input; its exit code says so
    child.stdin.end(input ?? '');
  });
}

/**
 * Runs one command line in the platform's shell. On Windows the line goes to cmd.exe exactly as written: wrapped in one
 * pair of outer quotes, which `/s` strips, and passed verbatim, because Node's own argument quoting turns a quoted
 * interpreter path ("C:/venv/python.exe" -I ...) into \"...\", which cmd.exe cannot find.
 */
export function shell(line, { cwd } = {}) {
  return process.platform === 'win32' ? run('cmd.exe', ['/d', '/s', '/c', `"${line}"`], { cwd, windowsVerbatimArguments: true }) : run('sh', ['-c', line], { cwd });
}
