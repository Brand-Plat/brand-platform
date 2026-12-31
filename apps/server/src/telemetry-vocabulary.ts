import { operations } from '@repo/contracts';
import * as states from '@repo/contracts/states';
import { pendingStates, problems } from '@repo/errors';
import { API_PREFIX } from './module.ts';

type States = typeof states;
type Machine = Extract<keyof States, `${string}_MOVES`>;
type MachineState = { [M in Machine]: keyof States[M] }[Machine];

type Operations = typeof operations;
type StageZeroTemplate = {
  [Id in keyof Operations]: Operations[Id] extends { stage: '0'; path: infer Path extends string }
    ? `${typeof API_PREFIX}${Path}`
    : never;
}[keyof Operations];

const keysOf = <T extends object>(object: T) => Object.keys(object) as (keyof T)[];

const machineStates = Object.entries(states)
  .filter(([name]) => name.endsWith('_MOVES'))
  .flatMap(([, moves]) => Object.keys(moves) as MachineState[]);

const stageZeroTemplates = Object.values(operations)
  .filter((operation) => operation.stage === '0' && !('proposed' in operation && operation.proposed))
  .map(({ path }) => `${API_PREFIX}${path}` as StageZeroTemplate);

/**
 * Every word a log line or span of the server may hold; telemetry removes any other (docs/architecture/OBSERVABILITY.md).
 * A provider, table or queue name joins it with the task that first uses one.
 */
export const telemetryVocabulary = [
  ...states.ORDER_STATES,
  ...machineStates,
  ...keysOf(problems),
  ...keysOf(pendingStates),
  ...stageZeroTemplates,
] as const;
