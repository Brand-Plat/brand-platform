import { compose, openTelemetry, type Parts, shippedParts } from './composition-root.ts';
import { loadConfig } from './config/environment.ts';
import { createApp } from './http/app.ts';
import { runUntilStopped } from './shutdown.ts';

/** The HTTP process: serves the modules' routes and runs no job (ADR-0054 Decision 4). */
export async function main(env: NodeJS.ProcessEnv, parts: Parts = shippedParts, timeoutMs?: number): Promise<void> {
  const config = loadConfig(env);
  const telemetry = openTelemetry('server', config);
  const log = telemetry.logger('http');
  await runUntilStopped(
    log,
    async () => {
      const root = await compose(telemetry, parts);
      const app = createApp(telemetry, root.modules);
      app.addHook('onClose', () => root.stop());
      try {
        await app.listen(config.http);
      } catch (error) {
        // the resources log their own failures, and the reason it could not start is the one to report (R-OPS-011)
        await app.close().catch(() => undefined);
        throw error;
      }
      log.info({ event: 'server.started', port: config.http.port });
      return { stop: () => app.close() };
    },
    timeoutMs,
  );
}

if (import.meta.main) await main(process.env);
