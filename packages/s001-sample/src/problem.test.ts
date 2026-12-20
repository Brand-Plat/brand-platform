import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { CreateOrderRequest, Problem, ValidationProblem } from './contracts.js';
import {
  PROBLEM_CONTENT_TYPE,
  ProblemError,
  problemFor,
  problemFromIssues,
  problemFromOutcome,
  requireIdempotencyKey,
} from './problem.js';

const trace = '0af7651916cd43dd8448eb211c80319c';

describe('requireIdempotencyKey', () => {
  it('S-001 AC-9 a present key is returned', () => {
    expect(requireIdempotencyKey('k-1')).toBe('k-1');
  });

  it.each([undefined, '', 'x'.repeat(201), ['a', 'b']])('S-001 AC-9 key %j is IDEMPOTENCY_KEY_REQUIRED', (bad) => {
    expect(() => requireIdempotencyKey(bad)).toThrow(expect.objectContaining({ code: 'IDEMPOTENCY_KEY_REQUIRED' }));
  });
});

describe('problem', () => {
  it('S-001 AC-9 schema issues become a 422 VALIDATION_FAILED problem with field paths', () => {
    const result = CreateOrderRequest.safeParse({
      lines: [{ offerId: 'x', quantity: 0 }],
      deliveryPin: { lat: 1, lng: 38 },
      expectedTotal: { amountMinor: 1.5, currency: 'ETB' },
    });
    const body = problemFromIssues(result.success ? [] : result.error.issues, trace);
    expect(ValidationProblem.parse(body)).toEqual(body);
    expect(body.status).toBe(422);
    expect(body.code).toBe('VALIDATION_FAILED');
    expect(body.traceId).toBe(trace);
    expect(body.errors.map((e) => e.field).sort()).toEqual([
      'deliveryPin.lat',
      'expectedTotal.amountMinor',
      'lines[0].offerId',
      'lines[0].quantity',
    ]);
  });

  it('S-001 AC-26 a field error detail never repeats the rejected value', () => {
    const issues = z.object({ lat: z.number().max(15) }).safeParse({ lat: 38.7654321 }).error?.issues ?? [];
    const body = problemFromIssues(issues, trace);
    expect(JSON.stringify(body)).not.toContain('38.7654321');
  });

  it('S-001 AC-8 a problem error carries its catalogue status and the trace id', () => {
    const body = problemFor(new ProblemError('IDEMPOTENCY_KEY_REUSED'), trace);
    expect(Problem.parse(body)).toEqual(body);
    expect(body).toMatchObject({ status: 409, code: 'IDEMPOTENCY_KEY_REUSED', traceId: trace });
    expect(body.type).toBe('urn:s001:problem:idempotency-key-reused');
  });

  it('S-001 AC-10 an unknown error becomes 500 SYSTEM_INTERNAL_ERROR with no detail', () => {
    const body = problemFor(new Error('secret internals'), trace);
    expect(body).toEqual({
      type: 'urn:s001:problem:system-internal-error',
      title: 'Internal error',
      status: 500,
      code: 'SYSTEM_INTERNAL_ERROR',
      traceId: trace,
    });
  });

  it('S-001 AC-9 a request body the framework could not read is a 422 problem', () => {
    const body = problemFor(Object.assign(new Error('bad json'), { statusCode: 400 }), trace);
    expect(body).toMatchObject({ status: 422, code: 'VALIDATION_FAILED' });
    expect(PROBLEM_CONTENT_TYPE).toBe('application/problem+json');
  });

  it('S-001 AC-9 each refused order outcome maps to its catalogue problem', () => {
    expect(problemFromOutcome({ kind: 'keyReused' }).code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(problemFromOutcome({ kind: 'priceChanged' }).code).toBe('CART_PRICE_CHANGED');
    const notFound = problemFromOutcome({ kind: 'offerNotFound', lineIndex: 2 });
    expect(notFound.code).toBe('CATALOGUE_OFFER_NOT_FOUND');
    expect(notFound.errors).toEqual([
      { field: 'lines[2].offerId', code: 'CATALOGUE_OFFER_NOT_FOUND', detail: 'No such offer' },
    ]);
  });
});
