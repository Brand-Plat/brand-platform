// Problem responses (RFC 9457) for the sample module, shared so both arms send identical bodies. Codes and statuses
// come from docs/api/error-catalogue.yaml.
import type { FieldError, Problem, ValidationProblem } from './contracts.js';
import type { OrderOutcome } from './domain.js';

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';

const CATALOGUE = {
  VALIDATION_FAILED: { status: 422, title: 'Validation failed' },
  IDEMPOTENCY_KEY_REQUIRED: { status: 400, title: 'Idempotency-Key header required' },
  IDEMPOTENCY_KEY_REUSED: { status: 409, title: 'Idempotency key reused with a different payload' },
  CART_PRICE_CHANGED: { status: 409, title: 'Price changed' },
  CATALOGUE_OFFER_NOT_FOUND: { status: 404, title: 'Offer not found' },
  SYSTEM_INTERNAL_ERROR: { status: 500, title: 'Internal error' },
} as const;
export type ProblemCode = keyof typeof CATALOGUE;

/** An expected failure a handler raises; the global error handler turns it into a problem response. */
export class ProblemError extends Error {
  constructor(
    readonly code: ProblemCode,
    readonly errors?: FieldError[],
  ) {
    super(code);
  }

  get status(): number {
    return CATALOGUE[this.code].status;
  }
}

export interface ZodLikeIssue {
  path: readonly PropertyKey[];
  code: string;
  message: string;
}

const base = (code: ProblemCode, traceId: string): Problem => ({
  type: `urn:s001:problem:${code.toLowerCase().replaceAll('_', '-')}`,
  title: CATALOGUE[code].title,
  status: CATALOGUE[code].status,
  code,
  traceId,
});

/** A dotted path with array indexes in brackets, as in `lines[0].quantity`. */
export function fieldPath(path: readonly PropertyKey[]): string {
  return path.reduce<string>((acc, key) => {
    if (typeof key === 'number') return `${acc}[${key}]`;
    return acc ? `${acc}.${String(key)}` : String(key);
  }, '');
}

/** Zod issues as a 422 VALIDATION_FAILED problem. Zod's messages name the rule, never the rejected value. */
export function problemFromIssues(issues: readonly ZodLikeIssue[], traceId: string): ValidationProblem {
  const errors = issues.map((issue) => ({
    field: fieldPath(issue.path) || 'body',
    code: issue.code.toUpperCase(),
    detail: issue.message,
  }));
  return { ...base('VALIDATION_FAILED', traceId), errors };
}

const UNREADABLE_BODY: FieldError = {
  field: 'body',
  code: 'VALIDATION_FAILED',
  detail: 'The request body could not be read',
};

/** The problem for any thrown value: our ProblemError, a 4xx the framework raised while reading the body, or a 500. */
export function problemFor(error: unknown, traceId: string): Problem | ValidationProblem {
  if (error instanceof ProblemError) {
    return error.errors ? { ...base(error.code, traceId), errors: error.errors } : base(error.code, traceId);
  }
  const status = (error as { statusCode?: unknown } | null)?.statusCode;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return { ...base('VALIDATION_FAILED', traceId), errors: [UNREADABLE_BODY] };
  }
  return base('SYSTEM_INTERNAL_ERROR', traceId);
}

/** The Idempotency-Key a state-changing POST requires (API_GUIDELINES.md "Idempotency"), or IDEMPOTENCY_KEY_REQUIRED. */
export function requireIdempotencyKey(header: unknown): string {
  if (typeof header === 'string' && header.length > 0 && header.length <= 200) return header;
  throw new ProblemError('IDEMPOTENCY_KEY_REQUIRED');
}

/** The error for an order outcome that created nothing. */
export function problemFromOutcome(outcome: Exclude<OrderOutcome, { order: unknown }>): ProblemError {
  switch (outcome.kind) {
    case 'keyReused':
      return new ProblemError('IDEMPOTENCY_KEY_REUSED');
    case 'priceChanged':
      return new ProblemError('CART_PRICE_CHANGED');
    case 'offerNotFound':
      return new ProblemError('CATALOGUE_OFFER_NOT_FOUND', [
        { field: `lines[${outcome.lineIndex}].offerId`, code: 'CATALOGUE_OFFER_NOT_FOUND', detail: 'No such offer' },
      ]);
  }
}
