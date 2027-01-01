import type { BodyOf, operations as contracts, QueryOf, ResponseOf } from '@repo/contracts';
import { expect, it } from 'vitest';
import type { operations as generated } from '../src/generated/schema.ts';

// These checks are types: `pnpm typecheck` fails when the generated client types differ from the contracts. They go over
// every generated operation, so a new one needs no edit here (docs/testing/gates/G-019.yaml).

type Contracts = typeof contracts;

/** An optional field is `a?: T` in the generated types and `a?: T | undefined` in Zod's; both become the first (ADR-0055). */
type Plain<T> = T extends object ? { [K in keyof T]: Plain<Exclude<T[K], undefined>> } : T;
type Same<A, B> = (<T>() => T extends Plain<A> ? 1 : 2) extends <T>() => T extends Plain<B> ? 1 : 2 ? true : false;

/** A query field read from text, such as `limit`, takes `unknown` in Zod; the document has the type it is read as (ADR-0055). */
type ReadAs<Taken, Read> = {
  [K in keyof Taken]: unknown extends Taken[K] ? (K extends keyof Read ? Read[K] : never) : Taken[K];
};
type ContractQuery<T> = T extends { query: { parse: (...sent: never[]) => infer Read } }
  ? ReadAs<QueryOf<T>, Read>
  : never;

type JsonOf<T> = T extends { content: { 'application/json': infer Json } } ? Json : undefined;
type GeneratedQuery<T> = T extends { parameters: { query?: infer Query } } ? Exclude<Query, undefined> : never;
type GeneratedBody<T> = T extends { requestBody: infer Body } ? JsonOf<Body> : never;
type GeneratedAnswer<T, Status> = T extends { responses: infer Answers }
  ? Status extends keyof Answers
    ? JsonOf<Answers[Status]>
    : 'the status is missing'
  : never;

type Matches<Operation, Contract extends { success: number }> = [
  Same<GeneratedQuery<Operation>, ContractQuery<Contract>>,
  Same<GeneratedBody<Operation>, BodyOf<Contract>>,
  Same<GeneratedAnswer<Operation, Contract['success']>, ResponseOf<Contract>>,
] extends [true, true, true]
  ? true
  : false;

type Different = {
  [K in keyof generated]: K extends keyof Contracts
    ? Matches<generated[K], Contracts[K]> extends true
      ? never
      : K
    : K;
}[keyof generated];

it('the client types of every generated operation are those of its contract', () => {
  // the compiler's message names each operation that is missing here (G-019)
  const different: Record<Different, 'differs from its contract'> = {};

  expect(different).toEqual({});
});

it('another type, name or optional flag is a difference, at any depth', () => {
  const same: [
    Same<{ a: string }, { a: number }>,
    Same<{ a: string }, { b: string }>,
    Same<{ a: string }, { a?: string }>,
    Same<{ a: { b: string }[] }, { a: { b: unknown }[] }>,
  ] = [false, false, false, false];

  expect(same).not.toContain(true);
});

it('a query field read from text has the type it is read as', () => {
  const read: Same<Pick<ContractQuery<Contracts['listAuditLog']>, 'limit'>, { limit?: number }> = true;

  expect(read).toBe(true);
});

it('an optional field is the same however it is written', () => {
  const same: Same<{ a?: string }, { a?: string | undefined }> = true;

  expect(same).toBe(true);
});
