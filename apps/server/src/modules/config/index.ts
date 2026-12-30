import type { Module, ModuleDeps, Resource } from '../../module.ts';
import { healthRoutes } from './http/health.ts';

type ConfigDeps = ModuleDeps & { readonly resources: readonly Resource[] };

/** The config module. It serves the health routes; its facade is empty until T0-036 adds flags and settings. */
export function createConfigModule({ logger, resources }: ConfigDeps): Module {
  return { facade: {}, routes: healthRoutes(resources, logger('config')) };
}
