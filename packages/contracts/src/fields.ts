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
const moneyFields = { amountMinor: z.int(), currency: z.literal('ETB') };
/** Integer santim, never a float. For responses, which drop an unknown field; a request takes `requestMoney`. */
export const money = named('Money', z.object(moneyFields));
/**
 * Money in a request, which refuses an unknown field. It may be negative, as an adjustment is; an amount with a bound
 * takes one of the three below. It gets its component name with the first Stage 0 route that uses it
 * (docs/api/contracts/README.md, rule 8).
 */
export const requestMoney = z.strictObject(moneyFields);
/** Money that takes from or adds to a balance: the ledger refuses an entry of nothing (docs/architecture/DATA_SCHEMA_STAGE_B_TO_E.md). */
export const nonZeroRequestMoney = z.strictObject({
  ...moneyFields,
  amountMinor: z.int().refine((amount) => amount !== 0),
});
/**
 * Zero or more, such as a price or a delivery fee (docs/architecture/DATA_SCHEMA.md). No name here is `MoneyInput`: the
 * OpenAPI bridge gives that one to the request side of `Money`, and a name used twice is an error (ADR-0055 Decision 2).
 */
export const notNegativeRequestMoney = named(
  'NotNegativeRequestMoney',
  z.strictObject({ ...moneyFields, amountMinor: z.int().min(0) }),
);
/** One santim or more, such as a refund (docs/architecture/DATA_SCHEMA.md). */
export const positiveRequestMoney = named(
  'PositiveRequestMoney',
  z.strictObject({ ...moneyFields, amountMinor: z.int().min(1) }),
);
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
/** Text is read as a number only when it is all digits: `Number` rounds a long fraction and reads `0x64` (docs/api/contracts/README.md, rule 2). */
const digitsOnly = (value: unknown) => (typeof value === 'string' && !/^-?\d+$/.test(value) ? Number.NaN : value);
/** A whole number in a query string. */
export const queryInteger = z.preprocess(digitsOnly, z.coerce.number().int());
export const limit = z.preprocess(digitsOnly, z.coerce.number().int().min(1).max(LIST_LIMIT_MAX));

export type Money = z.infer<typeof money>;
