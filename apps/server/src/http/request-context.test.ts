import { createServer } from 'node:http';
import { json } from 'node:stream/consumers';
import { setTimeout as sleep } from 'node:timers/promises';
import { operation, operations } from '@repo/contracts';
import { startTelemetry } from '@repo/telemetry';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { recordedTelemetry, testEnvironment, withoutChecks } from '../../test/run-http.ts';
import { route } from '../module.ts';
import { telemetryVocabulary } from '../telemetry-vocabulary.ts';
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
  query: z.strictObject({ word: z.string().optional() }),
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
  const { app, lines } = loggingApp();
  await app.inject('/api/health/live');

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

const PLANTED = [
  ['phone number', '0911234567', '911234567'],
  ['name', 'Abebe Kebede', 'Abebe'],
  ['Ethiopic name', 'አበበ ከበደ', 'አበበ'],
  ['address', 'Bole Road 12', 'Bole'],
  ['token', 'planted-token-4f1c', 'planted-token'],
] as const;

describe.each(PLANTED)('TM-013: a planted %s reaches no log line', (_, planted, trace) => {
  const encoded = encodeURIComponent(planted);
  const headers = { cookie: `a=${encoded}`, authorization: `Bearer ${encoded}`, 'user-agent': encoded };
  const address = `${encoded}?word=${encoded}`;

  it.each([
    ['a request that is answered', 200, { method: 'POST', url: `/api/echo/${address}`, payload: { note: planted } }],
    [
      'one with an unknown field',
      422,
      { method: 'POST', url: `/api/echo/${address}`, payload: { [planted]: planted } },
    ],
    ['one with an unknown query', 422, { method: 'GET', url: `/api/health/live?${encoded}=${encoded}` }],
    ['one to an unknown address', 404, { method: 'GET', url: `/api/unknown/${address}` }],
  ] as const)('in %s', async (_kind, status, request) => {
    const { app, text, lines } = loggingApp();
    const answer = await app.inject({ ...request, headers });

    expect(answer.statusCode).toBe(status);
    expect(lines().at(-1)?.event).toBe('http.request.completed');
    expect(text()).not.toContain(trace);
    expect(text()).not.toContain(encodeURIComponent(trace));
  });
});

async function openCollector() {
  type Batch = { resourceSpans: { scopeSpans: { spans: { name: string }[] }[] }[] };
  const names: string[] = [];
  const server = createServer(async (request, response) => {
    const { resourceSpans } = (await json(request)) as Batch;
    const spans = resourceSpans.flatMap(({ scopeSpans }) => scopeSpans.flatMap((scope) => scope.spans));
    names.push(...spans.map(({ name }) => name));
    response.end('{}');
  });
  const url = await new Promise<string>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${Object(server.address()).port}/v1/traces`)),
  );
  return { names, url, close: () => server.close() };
}

it.each([
  ['/api/offers:resolve', { offerIds: ['0193f5a5-0000-7a00-8b00-c0d0e0f01021'] }],
  ['/api/variants:resolve', { variantIds: ['0193f5a5-0000-7a00-8b00-c0d0e0f01021'] }],
])('%s is kept in the completion line and in the span name', async (url, payload) => {
  const collector = await openCollector();
  const written: string[] = [];
  const telemetry = startTelemetry({
    service: 'server',
    env: 'ci',
    releaseId: testEnvironment.RELEASE_ID,
    vocabulary: telemetryVocabulary,
    collectorUrl: collector.url,
    destination: { write: (line) => void written.push(line) },
  });
  const routes = [
    route(withoutChecks(operations.resolveOffers), async () => ({ items: [] })),
    route(withoutChecks(operations.resolveVariants), async () => ({ items: [] })),
  ];
  const answer = await createApp(telemetry, [{ facade: {}, routes }]).inject({ method: 'POST', url, payload });
  await expect.poll(() => written).toHaveLength(1);
  await telemetry.stop();
  collector.close();

  expect(answer.statusCode).toBe(200);
  expect(JSON.parse(written.join(''))).toMatchObject({ event: 'http.request.completed', 'http.route': url });
  expect(collector.names).toEqual([`POST ${url}`]);
});

it('of two requests at once, only the span of the one that failed is marked as failed', async () => {
  const { telemetry } = recordedTelemetry();
  const ended: { name: string; failure: unknown }[] = [];
  const span: typeof telemetry.span = async (name, options, work) => {
    try {
      const result = await telemetry.span(name, options, work);
      ended.push({ name, failure: null });
      return result;
    } catch (failure) {
      ended.push({ name, failure });
      throw failure;
    }
  };
  const failure = new Error('planted failure');
  const failing = route(echo, async () => {
    await sleep(20);
    throw failure;
  });
  const live = route(operations.getHealthLive, async () => sleep(5, { status: 'OK' as const }));
  const app = createApp({ ...telemetry, span }, [{ facade: {}, routes: [failing, live] }]);
  await Promise.all([app.inject(post()), app.inject('/api/health/live')]);

  await expect
    .poll(() => ended)
    .toEqual([
      { name: 'GET /api/health/live', failure: null },
      { name: 'POST /api/echo/{word}', failure },
    ]);
});
