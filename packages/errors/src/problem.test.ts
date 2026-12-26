import {
  type PendingResponse,
  type PendingStateCode,
  type ProblemCode,
  pendingStates,
  problem,
  problems,
} from '@repo/errors';
import { expect, it } from 'vitest';

const traceId = '4bf92f3577b34da6a3ce929d0e0e4736';

it("ADR-0014: the generated constants carry each code's status and retryability", () => {
  expect(problems.STOCK_INSUFFICIENT).toEqual({ status: 409, retryable: true });
  expect(problems.SYSTEM_INTERNAL_ERROR).toEqual({ status: 500, retryable: true });
  expect(Object.keys(problems)).toHaveLength(65);
  expect(pendingStates).toEqual({
    PAYMENT_PENDING_CONFIRMATION: { retryable: true },
    PAYMENT_UNKNOWN_STATE: { retryable: true },
    REFUND_PENDING_APPROVAL: { retryable: false },
    FISCAL_REGISTRATION_PENDING: { retryable: true },
    APPROVAL_REQUIRED: { retryable: false },
    RISK_REVIEW_REQUIRED: { retryable: false },
  });
});

it('ADR-0014: a problem has the documented shape', () => {
  const body = problem('STOCK_INSUFFICIENT', {
    traceId,
    detail: 'Size 42 is no longer available in the requested quantity.',
    errors: [{ field: 'lines[0].quantity', code: 'STOCK_INSUFFICIENT', detail: 'Only 1 left' }],
  });

  expect(body).toStrictEqual({
    type: 'urn:<brand>:problem:stock-insufficient',
    title: 'Stock insufficient',
    status: 409,
    code: 'STOCK_INSUFFICIENT',
    detail: 'Size 42 is no longer available in the requested quantity.',
    traceId,
    errors: [{ field: 'lines[0].quantity', code: 'STOCK_INSUFFICIENT', detail: 'Only 1 left' }],
  });
});

it('ADR-0014: absent detail and errors are left out', () => {
  const body = problem('ORDER_NOT_FOUND', { traceId });

  expect(body).toStrictEqual({
    type: 'urn:<brand>:problem:order-not-found',
    title: 'Order not found',
    status: 404,
    code: 'ORDER_NOT_FOUND',
    traceId,
  });
});

it('ADR-0014: a detail without field errors is kept', () => {
  const body = problem('ORDER_CANNOT_CANCEL', { traceId, detail: 'The order has left the warehouse.' });

  expect(body).toStrictEqual({
    type: 'urn:<brand>:problem:order-cannot-cancel',
    title: 'Order cannot cancel',
    status: 409,
    code: 'ORDER_CANNOT_CANCEL',
    detail: 'The order has left the warehouse.',
    traceId,
  });
});

it('ADR-0014: field errors without a detail are kept', () => {
  const errors = [{ field: 'landmark', code: 'VALIDATION_LANDMARK_REQUIRED', detail: 'Name a landmark' }] as const;

  const body = problem('VALIDATION_FAILED', { traceId, errors });

  expect(body).toStrictEqual({
    type: 'urn:<brand>:problem:validation-failed',
    title: 'Validation failed',
    status: 422,
    code: 'VALIDATION_FAILED',
    traceId,
    errors: [{ field: 'landmark', code: 'VALIDATION_LANDMARK_REQUIRED', detail: 'Name a landmark' }],
  });
});

it('R-SEC-011: a field error carries only its field, code and detail', () => {
  const errors = [
    { field: 'phone', code: 'VALIDATION_FAILED', detail: 'ሙከራ', rejectedValue: 'synthetic-marker' },
  ] as const;

  const body = problem('VALIDATION_FAILED', { traceId, errors });

  expect(body.errors).toStrictEqual([{ field: 'phone', code: 'VALIDATION_FAILED', detail: 'ሙከራ' }]);
});

it('R-SEC-011: nothing else on the occurrence reaches the body or replaces what the code decides', () => {
  const occurrence = { traceId, status: 500, title: 'Gone', rejectedValue: 'synthetic-marker' };

  const body = problem('ORDER_NOT_FOUND', occurrence);

  expect(body).toStrictEqual({
    type: 'urn:<brand>:problem:order-not-found',
    title: 'Order not found',
    status: 404,
    code: 'ORDER_NOT_FOUND',
    traceId,
  });
});

it('ADR-0014: the title depends only on the code', () => {
  const titles = [
    problem('RATE_LIMIT_EXCEEDED', { traceId }),
    problem('RATE_LIMIT_EXCEEDED', { traceId: 'another-trace', detail: 'Try again in 30 seconds.' }),
  ].map((body) => body.title);

  expect(titles).toEqual(['Rate limit exceeded', 'Rate limit exceeded']);
});

// Never called: `pnpm typecheck` fails if one of these starts to compile (docs/api/ERROR_CODES.md, Pending states).
void [
  // @ts-expect-error a pending state is not a problem
  () => problem('PAYMENT_PENDING_CONFIRMATION', { traceId }),
  // @ts-expect-error the code is not in the catalogue
  () => problem('NOT_IN_THE_CATALOGUE', { traceId }),
  // @ts-expect-error a pending state is not a field error's code
  () => problem('VALIDATION_FAILED', { traceId, errors: [{ field: 'a', code: 'APPROVAL_REQUIRED', detail: 'b' }] }),
  // @ts-expect-error a field error's code is in the catalogue too
  () => problem('VALIDATION_FAILED', { traceId, errors: [{ field: 'a', code: 'NOT_IN_THE_CATALOGUE', detail: 'b' }] }),
  // @ts-expect-error every problem carries the trace id
  () => problem('ORDER_NOT_FOUND', {}),
  // @ts-expect-error the status comes from the catalogue
  () => problem('ORDER_NOT_FOUND', { traceId, status: 500 }),
  // @ts-expect-error the title comes from the code
  () => problem('ORDER_NOT_FOUND', { traceId, title: 'Gone' }),
  (code: ProblemCode) => problem(code, { traceId }),
  (stateCode: PendingStateCode): PendingResponse => ({ stateCode }),
  // @ts-expect-error a problem's code is not a pending state
  (): PendingResponse => ({ stateCode: 'ORDER_NOT_FOUND' }),
];
