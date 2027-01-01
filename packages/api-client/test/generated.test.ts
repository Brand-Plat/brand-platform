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
/** `never` without a body; a body that may be left out is also `undefined` (G-019). */
type GeneratedBody<T> = T extends { requestBody: infer Body }
  ? JsonOf<Body>
  : T extends { requestBody?: infer Body }
    ? [Exclude<Body, undefined>] extends [never]
      ? never
      : JsonOf<Exclude<Body, undefined>> | undefined
    : never;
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

/** An operation as `openapi-typescript` writes it, with a query, a request body and an answer (G-019). */
type Sent<Query, Body, Answer> = {
  parameters: { query?: Query; header?: never; path?: never; cookie?: never };
  requestBody: { content: { 'application/json': Body } };
  responses: { 200: { headers: Record<string, unknown>; content: { 'application/json': Answer } } };
};
type Asked<Query, Answer> = Omit<Sent<Query, never, Answer>, 'requestBody'> & { requestBody?: never };

it('a wrong query is a difference, and the right one is not', () => {
  type Log = Contracts['listAuditLog'];
  type Text = 'actorId' | 'entityType' | 'entityId' | 'action' | 'from' | 'to' | 'cursor';
  type Query = { [K in Text]?: string } & { limit?: number };
  const matches: [
    Matches<Asked<Query, ResponseOf<Log>>, Log>,
    Matches<Asked<Omit<Query, 'limit'> & { limit?: string }, ResponseOf<Log>>, Log>,
    Matches<Asked<Omit<Query, 'cursor'>, ResponseOf<Log>>, Log>,
    Matches<Asked<never, ResponseOf<Log>>, Log>,
  ] = [true, false, false, false];

  expect(matches).toEqual([true, false, false, false]);
});

it('a wrong request body is a difference, and the right one is not', () => {
  type Price = Contracts['setPrice'];
  type Money = { amountMinor: number; currency: 'ETB' };
  type Body = { price: Money; compareAt?: Money; validFrom?: string; validTo?: string };
  const matches: [
    Matches<Sent<never, Body, ResponseOf<Price>>, Price>,
    Matches<Sent<never, Omit<Body, 'price'> & { price: string }, ResponseOf<Price>>, Price>,
    Matches<Sent<never, Omit<Body, 'validTo'>, ResponseOf<Price>>, Price>,
    Matches<Asked<never, ResponseOf<Price>>, Price>,
  ] = [true, false, false, false];

  expect(matches).toEqual([true, false, false, false]);
});

it('a request body that may be left out is a difference from none and from a required one', () => {
  type Live = Contracts['getHealthLive'];
  type Price = Contracts['setPrice'];
  type Optional<T extends { requestBody: unknown }> = Omit<T, 'requestBody'> & { requestBody?: T['requestBody'] };
  const matches: [
    Matches<Asked<never, ResponseOf<Live>>, Live>,
    Matches<Optional<Sent<never, { unexpected: string }, ResponseOf<Live>>>, Live>,
    Matches<Sent<never, { unexpected: string }, ResponseOf<Live>>, Live>,
    Matches<Sent<never, BodyOf<Price>, ResponseOf<Price>>, Price>,
    Matches<Optional<Sent<never, BodyOf<Price>, ResponseOf<Price>>>, Price>,
  ] = [true, false, false, true, false];

  expect(matches).toEqual([true, false, false, true, false]);
});

it('a query field read from text has the type it is read as', () => {
  const read: Same<Pick<ContractQuery<Contracts['listAuditLog']>, 'limit'>, { limit?: number }> = true;

  expect(read).toBe(true);
});

it('an optional field is the same however it is written', () => {
  const same: Same<{ a?: string }, { a?: string | undefined }> = true;

  expect(same).toBe(true);
});
