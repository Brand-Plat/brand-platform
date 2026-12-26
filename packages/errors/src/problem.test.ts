import { expect, it } from 'vitest';
import { pendingStates, problem, problems } from './index.ts';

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
];
