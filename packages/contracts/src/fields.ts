import { z } from 'zod';

/** Gives a schema the name its OpenAPI component has, so that others refer to it with `$ref` (ADR-0055 Decision 2). */
export function named<T extends z.ZodType>(name: string, schema: T): T {
  z.globalRegistry.add(schema, { id: name });
  return schema;
}

// The field types of docs/api/contracts/README.md, "Field notation".

/** A UUIDv7 string (ADR-0012). */
export const id = z.uuidv7();
export const timestamp = z.iso.datetime();
/** Integer santim, never a float. */
export const money = named('Money', z.object({ amountMinor: z.int(), currency: z.literal('ETB') }));
export const record = z.record(z.string(), z.unknown());
export const text = z.string().trim().min(1).max(5000);

/** One default and one maximum for every list route (Q-009). */
export const LIST_LIMIT_DEFAULT = 20;
export const LIST_LIMIT_MAX = 100;
/** Which column a list goes by; a minus in front turns it round. */
export const sortBy = <const T extends string>(...columns: T[]) =>
  z.enum(columns.flatMap((c) => [c, `-${c}`] as const) as [T | `-${T}`, ...(T | `-${T}`)[]]);
/** Where someone's own picture is, when they have set one. */
export const picture = z.string().nullable();
export const limit = z.coerce.number().int().min(1).max(LIST_LIMIT_MAX);

export type Money = z.infer<typeof money>;
