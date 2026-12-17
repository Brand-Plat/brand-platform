// The processes a factory run starts, and how it stops them (factory/DECISIONS.md item 5). `pnpm factory stop` asks
// the run's own process to stop: it ends every process it started, with their children, and starts no new one, so the
// run pauses where it was. Nothing is ended by name or by a process id read from a file.
import { spawn, spawnSync } from 'node:child_process';

// each process still running or still holding its output open, with when it started and ended
const live = new Map();
let stopping = false;
// how long a finished command's output may stay open before what holds it is ended
const LEFTOVER_MS = 2000;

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
  if (!child.pid) return;
  const ended = live.get(child)?.ended;
  if (process.platform === 'win32') {
    if (ended) endOrphans(child.pid, live.get(child));
    else spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    return;
  }
  try {
    process.kill(-child.pid, 'SIGKILL'); // the group startProcess() made it lead, which outlives it
  } catch {
    if (!ended) child.kill('SIGKILL');
  }
}

/**
 * Windows keeps no process group, so once a process has ended its children are found by their recorded parent id. Ids
 * are reused: only one created while our process was alive is its child.
 */
function endOrphans(pid, { started, ended }) {
  const at = (ms) => `[DateTimeOffset]::FromUnixTimeMilliseconds(${ms}).LocalDateTime`;
  const find = `Get-CimInstance Win32_Process -Filter 'ParentProcessId=${pid}' | Where-Object { $_.CreationDate -ge ${at(started)} -and $_.CreationDate -le ${at(ended)} }`;
  spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `${find} | ForEach-Object { taskkill /pid $_.ProcessId /T /F }`], { windowsHide: true, stdio: 'ignore' });
}

/** Starts a process the run can stop with its children. Throws StopRequested once a stop was asked for. */
export function startProcess(command, args, options) {
  if (stopping) throw new StopRequested();
  const times = { started: Date.now() };
  // on Linux and macOS it leads a process group of its own, so its children can be ended with it
  const child = spawn(command, args, { windowsHide: true, ...options, detached: process.platform !== 'win32' });
  live.set(child, times);
  child.on('exit', () => (times.ended = Date.now()));
  child.on('error', () => live.delete(child));
  child.on('close', () => live.delete(child));
  return child;
}

/**
 * Waits for a process to finish: { code, signal, error }, `error` when it never started. One that ended but left a
 * process holding its output open would never close, so what it left is ended.
 */
export function whenDone(child) {
  return new Promise((resolve) => {
    let leftover;
    child.on('error', (error) => {
      clearTimeout(leftover);
      resolve({ code: -1, error });
    });
    child.on('close', (code, signal) => {
      clearTimeout(leftover);
      resolve({ code: code ?? -1, signal });
    });
    child.on('exit', () => {
      leftover = setTimeout(() => {
        killTree(child);
        // whatever could not be ended no longer holds the run up: closing our side fires 'close'
        for (const stream of [child.stdout, child.stderr]) stream?.destroy();
      }, LEFTOVER_MS);
    });
  });
}

/** Ends what the run started and refuses to start more. */
export function stopAll() {
  stopping = true;
  for (const child of live.keys()) killTree(child);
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
 * so nobody reads it as a failure. One that could not be started is marked `notStarted`; with `timeoutMs`, one still
 * running then is ended and marked `timedOut`.
 */
export async function run(command, args, { cwd, env, input, timeoutMs, windowsVerbatimArguments } = {}) {
  const child = startProcess(command, args, { cwd, env: env ?? process.env, windowsVerbatimArguments });
  let stdout = '';
  let stderr = '';
  let timedOut = false;
  const stopIt = () => {
    timedOut = true;
    killTree(child);
  };
  const timer = timeoutMs ? setTimeout(stopIt, timeoutMs) : undefined;
  child.stdout.on('data', (d) => (stdout += d));
  child.stderr.on('data', (d) => (stderr += d));
  child.stdin.on('error', () => {}); // it ended before reading its input; its exit code says so
  child.stdin.end(input ?? '');
  const { code, error } = await whenDone(child);
  clearTimeout(timer);
  if (stopping && code !== 0) throw new StopRequested();
  return { code, stdout, stderr: error ? error.message : stderr, ...(error ? { notStarted: true } : {}), ...(timedOut ? { timedOut } : {}) };
}

/**
 * Runs one command line in the platform's shell. On Windows the line goes to cmd.exe exactly as written: wrapped in one
 * pair of outer quotes, which `/s` strips, and passed verbatim, because Node's own argument quoting turns a quoted
 * interpreter path ("C:/venv/python.exe" -I ...) into \"...\", which cmd.exe cannot find.
 */
export function shell(line, { cwd } = {}) {
  return process.platform === 'win32' ? run('cmd.exe', ['/d', '/s', '/c', `"${line}"`], { cwd, windowsVerbatimArguments: true }) : run('sh', ['-c', line], { cwd });
}
