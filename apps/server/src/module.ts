import type { Operation, ResponseOf } from '@repo/contracts';
import type { ProblemCode, problems } from '@repo/errors';
import type { Logger } from '@repo/telemetry';
import type { z } from 'zod';

/** Every module's routes are under it (docs/api/API_SURFACE.md). */
export const API_PREFIX = '/api';

type Parsed<O, Part extends string> = O extends { [P in Part]: infer Schema extends z.ZodType }
  ? z.output<Schema>
  : undefined;

type Accepted<O> = {
  readonly params: Readonly<Record<string, string>>;
  readonly query: Parsed<O, 'query'>;
  readonly body: Parsed<O, 'body'>;
};

/** A contract operation and the code that answers it. Build one with `route`, which ties the two types together. */
export type Route = {
  readonly operation: Operation;
  handle(accepted: { params: Record<string, string>; query: unknown; body: unknown }): Promise<unknown>;
};

/** Work the worker process runs until its signal aborts; then it ends soon, with nothing left half done (R-OPS-011). */
export type Job = {
  /**
   * Lower-case words with dots or hyphens between them, because it is part of a span name (R-OBS-002). A process
   * does not start with a name that telemetry would remove.
   */
  readonly name: string;
  run(signal: AbortSignal): Promise<void>;
};

/** The line the worker logs when a job ends (R-OBS-001). */
export const completedEvent = (job: Job): string => `worker.job.${job.name}.completed`;

/** What a module factory returns: `create<Name>Module(deps)` (ADR-0054 Decision 3). */
export type Module = {
  /** The only thing other modules may call (docs/architecture/ARCHITECTURE.md). */
  readonly facade: object;
  readonly routes?: readonly Route[];
  readonly jobs?: readonly Job[];
};

/** What every module may ask for; a factory's own `deps` type adds the facades and resources it needs. */
export type ModuleDeps = { readonly logger: (module: string) => Logger };

/** Something the process opens at start and closes at stop, such as a database pool. */
export type Resource = {
  /** The task that adds a resource also adds its name to `telemetryVocabulary`, or the logs lose it (R-SEC-010). */
  readonly name: string;
  /** Whether the process is unfit to serve without it (docs/api/contracts/core-ops.md, getHealthReady). */
  readonly required: boolean;
  /** Rejects when it cannot be used. It sets its own time limit, so that readiness always answers (R-OPS-010). */
  check(): Promise<void>;
  close(): Promise<void>;
};

/** Binds a handler to its operation, so that its input and its answer have the contract's types. */
export function route<O extends Operation>(
  operation: O,
  handle: (accepted: Accepted<O>) => Promise<ResponseOf<O>>,
): Route {
  return { operation, handle: (accepted) => handle(accepted as Accepted<O>) };
}

/** `field` is a path such as `lines[0].quantity`; `detail` is our own words and never repeats what was sent (R-SEC-011). */
export type RefusedField = { readonly field: string; readonly detail: string };

/** The codes whose status is 422 (docs/api/error-catalogue.yaml). */
type UnprocessableCode = {
  [Code in ProblemCode]: (typeof problems)[Code]['status'] extends 422 ? Code : never;
}[ProblemCode];

type Refusal =
  | [code: Exclude<ProblemCode, UnprocessableCode>]
  | [code: UnprocessableCode, fields: readonly [RefusedField, ...RefusedField[]]];

/**
 * A refusal the caller is told about by its catalogue code; one with status 422 also names the fields. Any other error is
 * answered as a masked 500 (ADR-0014).
 */
export class ProblemError extends Error {
  override readonly name = 'ProblemError';
  readonly code: ProblemCode;
  readonly fields: readonly RefusedField[] | undefined;

  constructor(...[code, fields]: Refusal) {
    super(code);
    this.code = code;
    this.fields = fields;
  }
}
