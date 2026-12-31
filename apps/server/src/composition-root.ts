import { isEventName, type Logger, startTelemetry, type Telemetry } from '@repo/telemetry';
import type { Config } from './config/environment.ts';
import { completedEvent, type Module, type ModuleDeps, type Resource } from './module.ts';
import { createConfigModule } from './modules/config/index.ts';
import { telemetryVocabulary } from './telemetry-vocabulary.ts';

/** What a process is made of. */
export type Parts = {
  /** Opened in this order and closed in the reverse one (ADR-0054 Decision 5). */
  readonly resources: readonly (() => Promise<Resource>)[];
  /** Wires the modules: one comes after those whose facades it is given (ADR-0054 Decision 3). */
  modules(deps: ModuleDeps & { readonly resources: readonly Resource[] }): readonly Module[];
};

/** What both entrypoints run. */
export const shippedParts: Parts = {
  resources: [],
  modules: (deps) => [createConfigModule(deps)],
};

export type Root = {
  readonly modules: readonly Module[];
  /** Closes every resource in the reverse of the order they opened; rejects at the end if one failed (ADR-0054 Decision 5). */
  stop(): Promise<void>;
};

export function openTelemetry(service: 'server' | 'worker', config: Config): Telemetry {
  const { appEnv: env, releaseId } = config;
  return startTelemetry({ service, env, releaseId, vocabulary: telemetryVocabulary });
}

/** Telemetry removes an event name it does not accept, and then nobody could tell which job ended (R-OBS-001). */
function requireLoggableJobs(log: Logger, modules: readonly Module[]): void {
  const jobs = modules.flatMap((module) => module.jobs ?? []);
  const position = jobs.findIndex((job) => !isEventName(completedEvent(job))) + 1;
  if (position === 0) return;
  // the line of the failed start loses the message, and a number survives (R-SEC-010)
  log.error({ event: 'job.name.rejected', position });
  throw new Error(`the name of job ${position} is too long or not in the form Job asks for`);
}

/**
 * Opens the resources, then wires the modules. When one fails, what is already open is closed before the error is
 * passed on (ADR-0054 Decision 5).
 */
export async function compose(telemetry: Telemetry, parts: Parts): Promise<Root> {
  const { logger } = telemetry;
  const log = logger('composition');
  const resources: Resource[] = [];

  const closeAll = async () => {
    const failures: unknown[] = [];
    for (const resource of resources.toReversed()) {
      try {
        await resource.close();
      } catch (error) {
        log.error({ event: 'resource.close.failed', error });
        failures.push(error);
      }
    }
    return failures;
  };

  try {
    for (const open of parts.resources) resources.push(await open());
    const modules = parts.modules({ logger, resources });
    requireLoggableJobs(log, modules);
    return {
      modules,
      stop: async () => {
        const failures = await closeAll();
        await telemetry.stop();
        if (failures.length > 0) throw new AggregateError(failures, 'a resource did not close');
      },
    };
  } catch (error) {
    await closeAll();
    throw error;
  }
}
