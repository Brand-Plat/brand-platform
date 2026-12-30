import type { Logger } from '@repo/telemetry';

const SHUTDOWN_TIMEOUT_MS = 10_000;

export type Running = { stop(): Promise<void> };

/**
 * Runs one entrypoint from start to exit. SIGTERM or SIGINT stops it, also while it is still starting. The process ends
 * with 0 when it stopped cleanly, and with 1 when it could not start, a part failed to stop, or anything still keeps it
 * alive after `timeoutMs` (ADR-0054 Decision 5, R-OPS-011).
 */
export async function runUntilStopped(
  log: Logger,
  start: () => Promise<Running>,
  timeoutMs = SHUTDOWN_TIMEOUT_MS,
): Promise<void> {
  const starting = start();
  let stopping = false;

  const stop = async () => {
    if (stopping) return;
    stopping = true;
    log.info({ event: 'server.stopping' });
    const deadline = setTimeout(() => {
      log.fatal({ event: 'server.stop.timedout', timeoutMs });
      process.exit(1);
    }, timeoutMs);
    try {
      await (await starting).stop();
      log.info({ event: 'server.stopped' });
      process.exitCode = 0;
    } catch (error) {
      log.error({ event: 'server.stop.failed', error });
      process.exitCode = 1;
    }
    // it no longer holds the process open, and still ends one that something else holds (R-OPS-011)
    deadline.unref();
  };

  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);

  try {
    await starting;
  } catch (error) {
    log.fatal({ event: 'server.start.failed', error });
    process.exit(1);
  }
}
