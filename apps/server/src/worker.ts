import type { Telemetry } from '@repo/telemetry';
import { compose, openTelemetry, type Parts, shippedParts } from './composition-root.ts';
import { loadConfig } from './config/environment.ts';
import { completedEvent, type Job } from './module.ts';
import { runUntilStopped } from './shutdown.ts';

const ONE_DAY_MS = 86_400_000;

/**
 * Runs one job in a span of its own and logs one line when it ends (R-OBS-001). A failed job does not end the others;
 * retries are T0-033's.
 */
async function runJob(telemetry: Telemetry, job: Job, signal: AbortSignal): Promise<void> {
  const log = telemetry.logger('worker');
  const event = completedEvent(job);
  const started = performance.now();
  const durationMs = () => Math.round(performance.now() - started);
  await telemetry
    .span(`worker.job.${job.name}`, { parent: null }, async () => {
      try {
        await job.run(signal);
        log.info({ event, succeeded: true, durationMs: durationMs() });
      } catch (error) {
        log.error({ event, succeeded: false, durationMs: durationMs(), error });
        throw error;
      }
    })
    .catch(() => undefined);
}

/** The worker process: runs the modules' jobs and opens no listener (ADR-0054 Decision 4). */
export async function main(env: NodeJS.ProcessEnv, parts: Parts = shippedParts, timeoutMs?: number): Promise<void> {
  const telemetry = openTelemetry('worker', loadConfig(env));
  const log = telemetry.logger('worker');
  await runUntilStopped(
    log,
    async () => {
      const root = await compose(telemetry, parts);
      const stopping = new AbortController();
      const jobs = root.modules.flatMap((module) => module.jobs ?? []);
      log.info({ event: 'worker.started', jobCount: jobs.length });
      const running = jobs.map((job) => runJob(telemetry, job, stopping.signal));
      const keepAlive = setInterval(() => undefined, ONE_DAY_MS);
      return {
        stop: async () => {
          stopping.abort();
          await Promise.all(running);
          clearInterval(keepAlive);
          await root.stop();
          log.info({ event: 'worker.stopped' });
        },
      };
    },
    timeoutMs,
  );
}

if (import.meta.main) await main(process.env);
