import { operation } from '@repo/contracts';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { appWith } from '../../test/run-http.ts';
import { ProblemError, route } from '../module.ts';

const PHONE = '+251911234567';

const save = operation({
  id: 'save',
  method: 'POST',
  path: '/things',
  stage: 'test',
  module: 'config',
  auth: { kind: 'internal' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({ limit: z.coerce.number().max(100).optional() }),
  body: z.strictObject({ lines: z.array(z.strictObject({ quantity: z.int().max(9) })) }),
  response: z.object({ saved: z.boolean() }),
  errors: ['STOCK_INSUFFICIENT'],
});

type Answer = () => Promise<{ saved: boolean }>;
const appThat = (answer: Answer = async () => ({ saved: true })) => appWith(route(save, answer));

async function send(app: ReturnType<typeof appThat>['app'], payload: unknown, headers: Record<string, string> = {}) {
  const answer = await app.inject({
    method: 'POST',
    url: '/api/things',
    headers: { 'content-type': 'application/json', ...headers },
    payload: typeof payload === 'string' ? payload : JSON.stringify(payload),
  });
  expect(answer.headers['content-type']).toBe('application/problem+json; charset=utf-8');
  const body = answer.json<Record<string, unknown>>();
  expect(body.traceId).toMatch(/^[0-9a-f]{32}$/);
  expect(body.traceId).toBe(answer.headers['trace-id']);
  expect(body.status).toBe(answer.statusCode);
  expect(answer.body).not.toContain('911234567');
  return body;
}

it('a wrong value is refused by field, without the value', async () => {
  const body = await send(appThat().app, { lines: [{ quantity: 1 }, { quantity: PHONE }] });

  expect(body).toEqual({
    type: 'urn:<brand>:problem:validation-failed',
    title: 'Validation failed',
    status: 422,
    code: 'VALIDATION_FAILED',
    traceId: expect.any(String),
    errors: [{ field: 'lines[1].quantity', code: 'VALIDATION_FAILED', detail: 'This has the wrong type.' }],
  });
});

it('an unknown field is refused, and its name is not repeated', async () => {
  const body = await send(appThat().app, { lines: [{ quantity: 1, [PHONE]: PHONE }], [PHONE]: 1 });

  expect(body.errors).toEqual([
    { field: 'lines[0]', code: 'VALIDATION_FAILED', detail: 'This has a field that is not accepted here.' },
    { field: 'body', code: 'VALIDATION_FAILED', detail: 'This has a field that is not accepted here.' },
  ]);
});

it('a wrong query parameter is named', async () => {
  const { app } = appThat();
  const answer = await app.inject({ method: 'POST', url: '/api/things?limit=101', payload: { lines: [] } });

  expect(answer.statusCode).toBe(422);
  expect(answer.json()).toMatchObject({ errors: [{ field: 'limit', detail: 'This is too large.' }] });
});

it.each([
  ['malformed', `{"lines": ${PHONE}`, 'application/json'],
  ['empty', '', 'application/json'],
  ['oversized', JSON.stringify({ note: PHONE.repeat(100_000) }), 'application/json'],
  ['of the wrong type', `<lines>${PHONE}</lines>`, 'application/xml'],
  ['plain text', PHONE, 'text/plain'],
])('a body that is %s is refused', async (_, payload, contentType) => {
  const body = await send(appThat().app, payload, { 'content-type': contentType });

  expect(body).toMatchObject({ code: 'VALIDATION_FAILED', errors: [{ field: 'body', code: 'VALIDATION_FAILED' }] });
});

it.each([
  ['a valid body', '{}'],
  ['a broken body', `{"broken": ${PHONE}`],
])('an unknown route is not found, with %s', async (_, payload) => {
  const answer = await appThat().app.inject({
    method: 'POST',
    url: `/api/unknown/${PHONE}`,
    headers: { 'content-type': 'application/json' },
    payload,
  });

  expect(answer.headers['content-type']).toBe('application/problem+json; charset=utf-8');
  expect(answer.json()).toEqual({
    type: 'urn:<brand>:problem:resource-not-found',
    title: 'Resource not found',
    status: 404,
    code: 'RESOURCE_NOT_FOUND',
    traceId: answer.headers['trace-id'],
  });
});

const masked = {
  type: 'urn:<brand>:problem:system-internal-error',
  title: 'System internal error',
  status: 500,
  code: 'SYSTEM_INTERNAL_ERROR',
  traceId: expect.any(String),
};

it.each<[string, Answer]>([
  ['an unexpected error', async () => Promise.reject(new TypeError(`cannot reach ${PHONE}`))],
  ['a thrown value that is no error', async () => Promise.reject(PHONE)],
  [
    'an error that carries a status of its own',
    async () => Promise.reject(Object.assign(new Error(PHONE), { statusCode: 400 })),
  ],
  ['an answer its schema refuses', async () => ({ saved: PHONE }) as unknown as { saved: boolean }],
])('%s is masked and logged', async (_, answer) => {
  const { app, lines, text } = appThat(answer);
  const body = await send(app, { lines: [] });

  expect(body).toEqual(masked);
  expect(lines()).toMatchObject([
    { event: 'http.request.failed', level: 'error', traceId: body.traceId },
    { event: 'http.request.completed', 'http.response.status_code': 500 },
  ]);
  expect(text()).not.toContain('911234567');
});

it('a refusal keeps its code and is no failure', async () => {
  const { app, lines } = appThat(async () => {
    throw new ProblemError('STOCK_INSUFFICIENT');
  });
  const body = await send(app, { lines: [] });

  expect(body).toMatchObject({ status: 409, code: 'STOCK_INSUFFICIENT' });
  expect(lines().map((line) => line.event)).toEqual(['http.request.completed']);
});
