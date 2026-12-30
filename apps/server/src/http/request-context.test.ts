import { setTimeout as sleep } from 'node:timers/promises';
import { operation, operations } from '@repo/contracts';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { appWith, recordedTelemetry } from '../../test/run-http.ts';
import { route } from '../module.ts';
import { createApp } from './app.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TRACE = /^[0-9a-f]{32}$/;

const echo = operation({
  id: 'echo',
  method: 'POST',
  path: '/echo/{word}',
  stage: 'test',
  module: 'config',
  auth: { kind: 'internal' },
  idempotencyKey: false,
  success: 200,
  body: z.strictObject({ note: z.string() }),
  errors: [],
});

function loggingApp() {
  const recorded = recordedTelemetry();
  const log = recorded.telemetry.logger('config');
  const routes = [
    route(echo, async () => {
      log.info({ event: 'echo.started' });
      await sleep(5);
      log.info({ event: 'echo.finished' });
      return undefined;
    }),
    route(operations.getHealthLive, async () => ({ status: 'OK' as const })),
  ];
  return { ...recorded, app: createApp(recorded.telemetry, [{ facade: {}, routes }]) };
}

const post = (headers: Record<string, string> = {}) => ({
  method: 'POST' as const,
  url: '/api/echo/hello',
  headers,
  payload: { note: 'x' },
});

it('every line of a request carries its UUID requestId', async () => {
  const { app, lines } = loggingApp();
  const answers = await Promise.all([app.inject(post()), app.inject(post())]);

  const requests = [...Map.groupBy(lines(), (line) => line.requestId)].map(([requestId, own]) => ({
    requestId,
    traceIds: [...new Set(own.map((line) => line.traceId))],
    events: own.map((line) => line.event),
  }));
  const request = {
    requestId: expect.stringMatching(UUID),
    traceIds: [expect.stringMatching(TRACE)],
    events: ['echo.started', 'echo.finished', 'http.request.completed'],
  };
  expect(requests).toEqual([request, request]);
  expect(answers.map((answer) => answer.headers['trace-id']).sort()).toEqual(
    requests.flatMap(({ traceIds }) => traceIds).sort(),
  );
});

it('the ids survive body parsing', async () => {
  const { app, lines } = loggingApp();
  const address = await app.listen({ port: 0, host: '127.0.0.1' });
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(new TextEncoder().encode('{"note":'));
      await sleep(30);
      controller.enqueue(new TextEncoder().encode('"x"}'));
      controller.close();
    },
  });
  const answer = await fetch(`${address}/api/echo/hello`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
    duplex: 'half',
  });
  await app.close();

  expect(answer.status).toBe(200);
  const ids = { requestId: expect.stringMatching(UUID), traceId: answer.headers.get('trace-id') };
  expect(lines()).toMatchObject([ids, ids, ids]);
  expect(new Set(lines().map((line) => line.requestId)).size).toBe(1);
});

it('a client id is ignored', async () => {
  const { app, lines } = loggingApp();
  const sent = '0197b2c4-7a10-7c3e-9d11-9112345678ab';
  await app.inject(post({ 'request-id': sent, 'x-request-id': sent }));

  expect(lines()[0]?.requestId).toMatch(UUID);
  expect(lines()[0]?.requestId).not.toBe(sent);
});

it('a client traceparent is ignored', async () => {
  const { app } = loggingApp();
  const sent = '4bf92f3577b34da6a3ce929d0e0e4736';
  const answer = await app.inject(post({ traceparent: `00-${sent}-00f067aa0ba902b7-01` }));

  expect(answer.headers['trace-id']).toMatch(TRACE);
  expect(answer.headers['trace-id']).not.toBe(sent);
});

it.each([
  ['a known route', '/api/health/live', 200, { status: 'OK' }],
  ['an unknown route', '/api/nothing', 404, { code: 'RESOURCE_NOT_FOUND' }],
  ['a malformed address', '/api/%zz', 404, { code: 'RESOURCE_NOT_FOUND' }],
  ['an address with a part that is too long', `/api/echo/${'x'.repeat(200)}`, 404, { code: 'RESOURCE_NOT_FOUND' }],
])('%s is answered with a Trace-Id and logged once', async (_, url, status, body) => {
  const { app, lines } = loggingApp();
  const answer = await app.inject(url);

  expect(answer.statusCode).toBe(status);
  expect(answer.json()).toMatchObject(body);
  expect(answer.headers['trace-id']).toMatch(TRACE);
  expect(lines()).toMatchObject([
    {
      event: 'http.request.completed',
      requestId: expect.stringMatching(UUID),
      traceId: answer.headers['trace-id'],
      'http.response.status_code': status,
    },
  ]);
});

it('the completion line holds the route template, method, status and duration', async () => {
  const { app, lines } = appWith(route(operations.getHealthLive, async () => ({ status: 'OK' as const })));
  await app.inject('/api/health/live?word=secret');

  expect(lines()).toEqual([
    {
      level: 'info',
      ts: expect.any(String),
      service: 'server',
      env: 'ci',
      releaseId: '2026.12.29.1+3461430',
      module: 'http',
      requestId: expect.stringMatching(UUID),
      traceId: expect.stringMatching(TRACE),
      event: 'http.request.completed',
      'http.route': '/api/health/live',
      'http.request.method': 'GET',
      'http.response.status_code': 200,
      durationMs: expect.any(Number),
      aborted: false,
    },
  ]);
});

it.each([
  ['phone number', '0911234567', '911234567'],
  ['name', 'Abebe Kebede', 'Abebe'],
  ['Ethiopic name', 'አበበ ከበደ', 'አበበ'],
  ['address', 'Bole Road 12', 'Bole'],
  ['token', 'planted-token-4f1c', 'planted-token'],
])('TM-013: a planted %s in the path, query, headers and body reaches no log line', async (_, planted, trace) => {
  const { app, text, lines } = loggingApp();
  const encoded = encodeURIComponent(planted);
  const url = `/api/echo/${encoded}?word=${encoded}`;
  const headers = { cookie: `a=${encoded}`, authorization: `Bearer ${encoded}`, 'user-agent': encoded };
  await app.inject({ method: 'POST', url, headers, payload: { note: planted } });
  await app.inject({ method: 'POST', url, headers, payload: { [planted]: planted } });
  await app.inject({ url: `/api/unknown/${encoded}?word=${encoded}`, headers });

  expect(lines().filter((line) => line.event === 'http.request.completed')).toHaveLength(3);
  expect(text()).not.toContain(trace);
  expect(text()).not.toContain(encodeURIComponent(trace));
});
