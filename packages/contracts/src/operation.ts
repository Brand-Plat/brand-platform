import type { z } from 'zod';

export type Auth =
  | { kind: 'public' }
  | { kind: 'cart' }
  | { kind: 'customer' }
  | { kind: 'staff'; permission?: string }
  | { kind: 'warehouse' }
  | { kind: 'webhook' };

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
  errors: string[];
  /** Not in docs/api yet: the screens need it, and the contract file has to be written first. */
  proposed?: boolean;
};

export const operation = <const T extends Operation>(definition: T): T => definition;

type Part<T, K extends string> = T extends { [P in K]: infer S extends z.ZodType } ? S : never;
export type QueryOf<T> = z.input<Part<T, 'query'>>;
export type BodyOf<T> = z.input<Part<T, 'body'>>;
export type ResponseOf<T> = [Part<T, 'response'>] extends [never] ? undefined : z.output<Part<T, 'response'>>;
