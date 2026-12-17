// One process per task's run (factory/DECISIONS.md item 5). The lock says which process is running a task, so a second
// run refuses, `pnpm factory pending` can tell a live run from an interrupted one, and `pnpm factory stop` can reach
// the run even when the terminal or session that started it is gone.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { stopAll, stopRequested } from './processes.mjs';

const lockFile = (dir, taskId) => path.join(dir, '.locks', `${taskId}.json`);
const stopFile = (dir, taskId) => path.join(dir, '.locks', `${taskId}.stop`);

/** Whether a process with this id exists (one that may not be signalled exists too). */
export function processAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

/** The lock on a task: undefined when there is none, else { pid, startedAt, live, file }. An unreadable lock is live. */
export function readLock(dir, taskId, alive = processAlive) {
  const file = lockFile(dir, taskId);
  if (!existsSync(file)) return undefined;
  try {
    const { pid, startedAt } = JSON.parse(readFileSync(file, 'utf8'));
    return { pid, startedAt, live: alive(pid), file };
  } catch {
    return { live: true, file };
  }
}

/**
 * Takes the lock on a task for this process, or says why it cannot. A lock whose process is gone is replaced.
 * @returns {{problem?: string, replaced?: number, stopAsked?: () => boolean, release?: () => void}}
 */
export function takeLock(dir, taskId, { pid = process.pid, now = () => new Date().toISOString(), alive = processAlive } = {}) {
  mkdirSync(path.join(dir, '.locks'), { recursive: true });
  const held = readLock(dir, taskId, alive);
  if (held?.live) return { problem: `a run of ${taskId} is going already (process ${held.pid ?? 'unknown'}, since ${held.startedAt ?? 'unknown'}); stop it with 'pnpm factory stop ${taskId}', or, if that process is not a factory run, delete ${held.file}` };
  if (held) rmSync(held.file, { force: true });
  const file = lockFile(dir, taskId);
  try {
    writeFileSync(file, `${JSON.stringify({ pid, startedAt: now() })}\n`, { flag: 'wx' });
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    return { problem: `another run of ${taskId} started at the same moment` };
  }
  const stop = stopFile(dir, taskId);
  rmSync(stop, { force: true }); // asked of an earlier run
  let released = false;
  return {
    replaced: held?.pid,
    stopAsked: () => existsSync(stop),
    // once only: after it another run may hold the lock
    release: () => {
      if (released) return;
      released = true;
      rmSync(stop, { force: true });
      rmSync(file, { force: true });
    },
  };
}

/**
 * Runs `work` holding the task's lock, and ends what it started when a stop is asked for (pnpm factory stop, Ctrl+C).
 * `letGo` runs before the lock is released, however the work ended.
 */
export async function holdLock(dir, taskId, letGo, work) {
  const lock = takeLock(dir, taskId);
  if (lock.problem) throw new Error(lock.problem);
  if (lock.replaced) console.error(`warning: the earlier run of ${taskId} (process ${lock.replaced}) ended without finishing; an agent it had started may still be working in the worktree`);
  process.on('exit', lock.release);
  // SIGHUP: its terminal was closed
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, stopAll);
  const watch = setInterval(() => lock.stopAsked() && !stopRequested() && stopAll(), 1000);
  try {
    return await work();
  } finally {
    clearInterval(watch);
    letGo();
    lock.release();
  }
}

/**
 * Asks a task's run to stop and waits until it has let go of its lock.
 * @returns {Promise<{stopped: boolean, message: string, stale?: boolean}>}
 */
export async function askToStop(dir, taskId, { alive = processAlive, waitMs = 60000, pollMs = 500, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const held = readLock(dir, taskId, alive);
  if (!held) return { stopped: true, message: `no run of ${taskId} is going` };
  if (!held.live) {
    rmSync(held.file, { force: true });
    return { stopped: true, stale: true, message: `the process that ran ${taskId} (${held.pid}) is already gone; its lock is removed. An agent it had started may still be working: check before you remove the worktree` };
  }
  writeFileSync(stopFile(dir, taskId), '');
  for (let waited = 0; waited < waitMs; waited += pollMs) {
    if (!existsSync(held.file)) return { stopped: true, message: `the run of ${taskId} stopped; 'pnpm factory run ${taskId}' continues it` };
    await sleep(pollMs);
  }
  return { stopped: false, message: `the run of ${taskId} (process ${held.pid ?? 'unknown'}) has not stopped after ${Math.round(waitMs / 1000)} s; leave its worktree alone until it has` };
}
