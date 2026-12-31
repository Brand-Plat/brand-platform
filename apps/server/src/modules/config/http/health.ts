import { operations } from '@repo/contracts';
import type { Logger } from '@repo/telemetry';
import { ProblemError, type Resource, type Route, route } from '../../../module.ts';

/** Liveness depends on nothing, so that a store that is down does not get every process restarted (R-OPS-010). */
export function healthRoutes(resources: readonly Resource[], log: Logger): Route[] {
  const works = async (resource: Resource) => {
    try {
      await resource.check();
      return true;
    } catch (error) {
      log.warn({ event: 'health.check.failed', resource: resource.name, required: resource.required, error });
      return false;
    }
  };

  return [
    route(operations.getHealthLive, async () => ({ status: 'OK' as const })),
    route(operations.getHealthReady, async () => {
      const results = await Promise.all(
        resources.map(async (resource) => ({
          name: resource.name,
          required: resource.required,
          ok: await works(resource),
        })),
      );
      const failed = results.filter(({ ok }) => !ok);
      if (failed.some(({ required }) => required)) throw new ProblemError('SYSTEM_MAINTENANCE');
      return {
        status: failed.length > 0 ? ('DEGRADED' as const) : ('OK' as const),
        checks: results.map(({ name, ok }) => ({ name, ok })),
      };
    }),
  ];
}
