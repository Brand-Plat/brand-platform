import type { PendingStateCode, ProblemCode } from '@repo/errors';
import { z } from 'zod';
import { named } from './fields.ts';

export type Auth =
  | { kind: 'public' }
  | { kind: 'cart' }
  | { kind: 'customer' }
  | { kind: 'staff'; permission?: string }
  | { kind: 'warehouse' }
  | { kind: 'webhook' }
  /** No signature and never public: the edge must refuse the route, which S-007 builds (docs/security/THREAT_MODEL.md TM-036). */
  | { kind: 'internal' };

export type Operation = {
  id: string;
  method: string;
  path: string;
  stage: string;
  module: string;
  auth: Auth;
  idempotencyKey: boolean;
  success: number;
  query?: z.ZodType;
  body?: z.ZodType;
  response?: z.ZodType;
  errors: (ProblemCode | PendingStateCode)[];
  /** Not in docs/api yet: the screens need it, and the contract file has to be written first. */
  proposed?: boolean;
};

/**
 * Describes one route. A Stage 0 request or response gets its component name from the operation id, such as
 * `PlaceOrderRequest`, unless it is a shared shape that has one. Later-stage and proposed routes get none: they are
 * not part of the API yet (docs/api/contracts/README.md, rule 8).
 */
export function operation<const T extends Operation>(definition: T): T {
  const { id, stage, proposed, body, response } = definition;
  if (stage === '0' && !proposed) {
    const name = `${id.charAt(0).toUpperCase()}${id.slice(1)}`;
    if (body) nameOnce(`${name}Request`, body);
    if (response) nameOnce(`${name}Response`, response);
  }
  return definition;
}

function nameOnce(name: string, schema: z.ZodType) {
  if (!z.globalRegistry.get(schema)?.id) named(name, schema);
}

type Part<T, K extends string> = T extends { [P in K]: infer S extends z.ZodType } ? S : never;
export type QueryOf<T> = z.input<Part<T, 'query'>>;
export type BodyOf<T> = z.input<Part<T, 'body'>>;
export type ResponseOf<T> = [Part<T, 'response'>] extends [never] ? undefined : z.output<Part<T, 'response'>>;
