// S-001 AC-7: the clients generated from each arm's OpenAPI file type the 201 body as the order and the 409 and 422
// bodies as the problem union. `pnpm --filter @repo/s001-clients typecheck` is the test: a wrong type is a tsc error.
// The file is typechecked and never run, so both libraries are imported as types only (they are dev dependencies).
import type createClient from 'openapi-fetch';
import type { expectTypeOf as expectTypeOfFn } from 'vitest';
import type { components as componentsA, paths as pathsA } from './arm-a.js';
import type { components as componentsB, paths as pathsB } from './arm-b.js';

type SchemasA = componentsA['schemas'];
type SchemasB = componentsB['schemas'];

declare const expectTypeOf: typeof expectTypeOfFn;
declare const clientA: ReturnType<typeof createClient<pathsA>>;
declare const clientB: ReturnType<typeof createClient<pathsB>>;
declare const bodyA: SchemasA['CreateOrderRequest'];
declare const bodyB: SchemasB['CreateOrderRequest'];
const headers = { 'Idempotency-Key': 'spike-type-test' };

type ErrorOf<R> = R extends { error?: infer E } ? Exclude<E, undefined> : never;
type DataOf<R> = R extends { data?: infer D } ? Exclude<D, undefined> : never;
// one status's problem body, so a 409 declared with the 422 schema (or the reverse) is caught, not hidden in the union
type OrderResponses<P> = P extends { '/api/orders': { post: { responses: infer R } } } ? R : never;
type ProblemBody<R, S extends keyof R> = R[S] extends { content: { 'application/problem+json': infer B } } ? B : never;

export async function armA(): Promise<void> {
  const result = await clientA.POST('/api/orders', { body: bodyA, headers });
  expectTypeOf<DataOf<typeof result>>().toEqualTypeOf<SchemasA['Order_Output']>();
  expectTypeOf<ErrorOf<typeof result>>().not.toBeAny();
  expectTypeOf<ErrorOf<typeof result>>().not.toBeUnknown();
  expectTypeOf<ErrorOf<typeof result>>().toEqualTypeOf<
    SchemasA['Problem_Output'] | SchemasA['ValidationProblem_Output']
  >();
  // the 422 member carries the field errors, so the union is not collapsed into one problem type
  expectTypeOf<Extract<ErrorOf<typeof result>, { errors: unknown }>>().toEqualTypeOf<
    SchemasA['ValidationProblem_Output']
  >();
  expectTypeOf<ProblemBody<OrderResponses<pathsA>, 409>>().toEqualTypeOf<SchemasA['Problem_Output']>();
  expectTypeOf<ProblemBody<OrderResponses<pathsA>, 422>>().toEqualTypeOf<SchemasA['ValidationProblem_Output']>();
}

export async function armB(): Promise<void> {
  const result = await clientB.POST('/api/orders', { body: bodyB, headers });
  expectTypeOf<DataOf<typeof result>>().toEqualTypeOf<SchemasB['Order']>();
  expectTypeOf<ErrorOf<typeof result>>().not.toBeAny();
  expectTypeOf<ErrorOf<typeof result>>().not.toBeUnknown();
  expectTypeOf<ErrorOf<typeof result>>().toEqualTypeOf<SchemasB['Problem'] | SchemasB['ValidationProblem']>();
  expectTypeOf<Extract<ErrorOf<typeof result>, { errors: unknown }>>().toEqualTypeOf<SchemasB['ValidationProblem']>();
  expectTypeOf<ProblemBody<OrderResponses<pathsB>, 409>>().toEqualTypeOf<SchemasB['Problem']>();
  expectTypeOf<ProblemBody<OrderResponses<pathsB>, 422>>().toEqualTypeOf<SchemasB['ValidationProblem']>();
}

// control: the same assertions reject an untyped error, so the checks above cannot pass vacuously
// @ts-expect-error unknown is rejected by not.toBeUnknown
expectTypeOf<unknown>().not.toBeUnknown();
// @ts-expect-error any is rejected by not.toBeAny
expectTypeOf<any>().not.toBeAny();
