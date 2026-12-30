import { startTelemetry, type Telemetry } from '@repo/telemetry';
import type { Config } from './config/environment.ts';
import type { Module, ModuleDeps, Resource } from './module.ts';
import { createConfigModule } from './modules/config/index.ts';
import { telemetryVocabulary } from './telemetry-vocabulary.ts';

/** What a process is made of besides the shipped modules; only a test adds any. */
export type Parts = {
  readonly resources?: readonly (() => Promise<Resource>)[];
  readonly modules?: readonly ((deps: ModuleDeps) => Module)[];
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

/**
 * Opens the resources and wires the modules, in order: a module comes after those whose facades it is given (ADR-0054
 * Decision 3). When one fails, what is already open is closed before the error is passed on.
 */
export async function compose(telemetry: Telemetry, parts: Parts = {}): Promise<Root> {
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
    for (const open of parts.resources ?? []) resources.push(await open());
    const modules = [
      createConfigModule({ logger, resources }),
      ...(parts.modules ?? []).map((create) => create({ logger })),
    ];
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
