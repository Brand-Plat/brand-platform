import { execFile } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { startTelemetry, type Telemetry } from './index.ts';

const planted = { phone: '+251911234567', name: 'Abebe Bikila', address: 'Bole road 12', ip: '196.188.120.4' };
const leak = /911234567|Abebe|Bole|196\.188/;
const service = { service: 'server', env: 'ci', releaseId: '2026.12.28.1+3073591' };
const vocabulary = ['SUCCEEDED', 'chapa'] as const;
const requestId = '0197b2c4-7a10-7c3e-9d11-9112345678ab';
const orderId = '0197b2c4-7a10-7c3e-9d11-9112345678ac';

const open: Telemetry[] = [];
const servers: Server[] = [];
afterEach(async () => {
  await Promise.all(open.splice(0).map((t) => t.stop()));
  for (const s of servers.splice(0)) {
    s.closeAllConnections();
    s.close();
  }
});

function start(options: { collectorUrl?: string } = {}) {
  const lines: string[] = [];
  const telemetry = startTelemetry({
    ...service,
    ...options,
    vocabulary,
    destination: { write: (line) => void lines.push(line) },
  });
  open.push(telemetry);
  return { telemetry, lines, logged: () => lines.map((l) => JSON.parse(l) as Record<string, unknown>) };
}

type Attribute = { key: string; value: Record<string, unknown> };
type WireSpan = {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  kind: number;
  startTimeUnixNano: string;
  endTimeUnixNano: string;
  attributes: Attribute[];
  events: { name: string; attributes: Attribute[] }[];
  links: { traceId: string; spanId: string }[];
  status: { code: number; message?: string };
};
type Payload = {
  resourceSpans: { resource: { attributes: Attribute[] }; scopeSpans: { spans: WireSpan[] }[] }[];
};

async function collector(answer: (respond: (status: number) => void) => void = (respond) => respond(200)) {
  const requests: { url: string; type: string; body: string }[] = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      requests.push({ url: req.url ?? '', type: req.headers['content-type'] ?? '', body });
      answer((status) => res.writeHead(req.url === '/elsewhere' ? 200 : status, { location: '/elsewhere' }).end('{}'));
    });
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const spans = () =>
    requests.flatMap((r) =>
      (JSON.parse(r.body) as Payload).resourceSpans.flatMap((s) => s.scopeSpans.flatMap((scope) => scope.spans)),
    );
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/traces`, requests, spans };
}

describe('a log line', () => {
  it('has every required field and the release id', async () => {
    const { telemetry, logged } = start();
    const log = telemetry.logger('payments');
    await telemetry.span('payment.confirm', { requestId }, async () => {
      log.info({ event: 'payment.confirmation.completed', outcome: 'SUCCEEDED', durationMs: 12 });
    });
    expect(logged()).toEqual([
      {
        ts: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/),
        level: 'info',
        ...service,
        module: 'payments',
        event: 'payment.confirmation.completed',
        traceId: expect.stringMatching(/^[0-9a-f]{32}$/),
        requestId,
        outcome: 'SUCCEEDED',
        durationMs: 12,
      },
    ]);
  });

  it('outside a request says so instead of leaving the ids out', () => {
    const { telemetry, logged } = start();
    telemetry.logger('orders').warn({ event: 'order.sweep.completed' });
    expect(logged()[0]).toMatchObject({ level: 'warn', traceId: null, requestId: null });
  });

  it.each(Object.entries(planted))('carries no planted %s, from fields, objects or errors', (field, value) => {
    const { telemetry, lines } = start();
    const log = telemetry.logger('identity');
    log.info({ event: 'planted.value', status: value, nested: { list: [value] } });
    log.error({ event: value, error: new Error(value, { cause: new Error(value) }) });
    log.info({ event: 'planted.field', [field]: value });
    expect(lines).toHaveLength(3);
    expect(lines.join('')).not.toMatch(leak);
  });

  it('cannot have its required fields replaced by the caller', () => {
    const { telemetry, logged } = start();
    telemetry.logger('orders').info({ event: 'order.placed', service: 'other', module: 'other', level: 'fatal' });
    expect(logged()[0]).toMatchObject({ service: 'server', module: 'orders', level: 'info' });
  });

  it('that cannot be built never throws into the caller', () => {
    const { telemetry, logged } = start();
    const broken = {
      get total(): number {
        throw new Error('0911234567');
      },
    };
    telemetry.logger('orders').info({ event: 'order.placed', broken });
    expect(logged()[0]).toMatchObject({ level: 'error', event: 'telemetry.log.failed', module: 'orders' });
  });
});

describe('a span', () => {
  it('reaches the collector as OTLP JSON', async () => {
    const { url, requests, spans } = await collector();
    const { telemetry } = start({ collectorUrl: url });
    await telemetry.span('checkout.reserve', { kind: 'client', attributes: { orderId, attempt: 2 } }, async (span) => {
      span.set({ ratio: 0.5, cached: true });
    });
    await telemetry.stop();
    expect(requests[0]).toMatchObject({ url: '/v1/traces', type: 'application/json' });
    const [resource] = (JSON.parse(requests[0]?.body ?? '') as Payload).resourceSpans;
    expect(resource?.resource.attributes).toEqual([
      { key: 'service.name', value: { stringValue: 'server' } },
      { key: 'service.version', value: { stringValue: service.releaseId } },
      { key: 'deployment.environment.name', value: { stringValue: 'ci' } },
    ]);
    const [span] = spans();
    expect(span).toMatchObject({
      name: 'checkout.reserve',
      kind: 3,
      status: { code: 0 },
      attributes: [
        { key: 'orderId', value: { stringValue: orderId } },
        { key: 'attempt', value: { intValue: '2' } },
        { key: 'ratio', value: { doubleValue: 0.5 } },
        { key: 'cached', value: { boolValue: true } },
      ],
    });
    expect(span?.traceId).toMatch(/^[0-9a-f]{32}$/);
    expect(span?.startTimeUnixNano).toMatch(/^\d{19}$/);
    expect(BigInt(span?.endTimeUnixNano ?? 0) >= BigInt(span?.startTimeUnixNano ?? 1)).toBe(true);
  });

  it.each(Object.entries(planted))('carries no planted %s in its name, attributes or error', async (field, value) => {
    const { url, requests, spans } = await collector();
    const { telemetry } = start({ collectorUrl: url });
    const failing = telemetry.span(
      value,
      { attributes: { status: value, [value]: value, [field]: value } },
      async (span) => {
        span.set({ list: [value] });
        throw Object.assign(new Error(`${value}\n${value}`), { code: value });
      },
    );
    await expect(failing).rejects.toThrow(value);
    await telemetry.stop();
    expect(spans()).toMatchObject([{ name: 'unnamed', status: { code: 2 }, events: [{ name: 'exception' }] }]);
    expect(JSON.stringify(spans()[0]?.events)).toContain('telemetry.test.ts');
    expect(requests.map((r) => r.body).join('')).not.toMatch(leak);
  });
});

describe('a span and its work', () => {
  const unreadable = Object.defineProperty(new Error('x'), 'code', {
    get: () => {
      throw new Error('0911234567');
    },
  });

  it('keeps a route template and a method as its name', async () => {
    const { url, spans } = await collector();
    const { telemetry } = start({ collectorUrl: url });
    await telemetry.span(
      'GET /api/orders/{orderId}',
      { attributes: { 'http.route': '/api/orders/:orderId' } },
      async () => {},
    );
    await telemetry.stop();
    expect(spans()[0]).toMatchObject({
      name: 'GET /api/orders/{orderId}',
      attributes: [{ key: 'http.route', value: { stringValue: '/api/orders/:orderId' } }],
    });
  });

  it.each([
    ['an error that cannot be read', unreadable],
    ['a thrown text', '0911234567'],
  ])('passes on %s unchanged', async (_, thrown) => {
    const { url, spans } = await collector();
    const { telemetry } = start({ collectorUrl: url });
    await expect(telemetry.span('order.place', { requestId }, () => Promise.reject(thrown))).rejects.toBe(thrown);
    await telemetry.stop();
    expect(spans()).toMatchObject([
      { status: { code: 2 }, attributes: [{ key: 'requestId', value: { stringValue: requestId } }] },
    ]);
  });

  it('exports a word only when it is in the vocabulary', async () => {
    const { url, spans } = await collector();
    const { telemetry } = start({ collectorUrl: url });
    const attributes = { provider: 'chapa', status: 'abebe', owner: 'ABEBE_KEBEDE' };
    await telemetry.span('payment.provider.verify', { attributes }, async () => {});
    await telemetry.span('abebe', {}, async () => {});
    await telemetry.stop();
    expect(spans()).toMatchObject([
      {
        name: 'payment.provider.verify',
        attributes: [
          { key: 'provider', value: { stringValue: 'chapa' } },
          { key: 'status', value: { stringValue: '[removed:word]' } },
          { key: 'owner', value: { stringValue: '[removed:word]' } },
        ],
      },
      { name: 'unnamed' },
    ]);
  });

  it('returns what its work returns', async () => {
    const { telemetry } = start();
    await expect(telemetry.span('order.place', {}, async () => 7)).resolves.toBe(7);
  });
});

describe('trace context', () => {
  const outboxPattern = /^00-[0-9a-f]{32}-[0-9a-f]{16}-[0-9a-f]{2}$/;

  it('crosses the outbox: a job started from the stored traceparent joins the trace', async () => {
    const { url, spans } = await collector();
    const { telemetry } = start({ collectorUrl: url });
    expect(telemetry.traceparent()).toBeNull();
    const stored = await telemetry.span('order.place', {}, async () => telemetry.traceparent());
    expect(stored).toMatch(outboxPattern);
    await telemetry.span('order.notify', { kind: 'consumer', parent: stored }, async () => {});
    await telemetry.span('order.sweep', { links: [stored, null, 'not-a-traceparent'] }, async () => {});
    await telemetry.stop();
    const [placed, notified, swept] = spans();
    expect(notified).toMatchObject({ traceId: placed?.traceId, parentSpanId: placed?.spanId });
    expect(swept?.traceId).not.toBe(placed?.traceId);
    expect(swept?.links).toEqual([{ traceId: placed?.traceId, spanId: placed?.spanId, attributes: [] }]);
  });

  it('nests by itself and carries the request id inwards', async () => {
    const { telemetry, logged } = start();
    await telemetry.span('order.place', { requestId }, async () => {
      await sleep(1);
      await telemetry.span('order.reserve', {}, async () => {
        telemetry.logger('orders').info({ event: 'order.reserved' });
      });
    });
    expect(logged()[0]).toMatchObject({ requestId });
  });
});

describe('the request id', () => {
  it('a job inside a request has the trace of its parent and no request id', async () => {
    const { telemetry, logged } = start();
    const parent = `00-${'a'.repeat(32)}-${'b'.repeat(16)}-01`;
    await telemetry.span('order.place', { requestId }, () =>
      telemetry.span('order.notify', { kind: 'consumer', parent }, async () => {
        telemetry.logger('orders').info({ event: 'order.notified' });
      }),
    );
    expect(logged()[0]).toMatchObject({ requestId: null, traceId: 'a'.repeat(32) });
  });

  it('a sweeper has a trace of its own and no request id', async () => {
    const { telemetry, logged } = start();
    await telemetry.span('order.place', { requestId }, () =>
      telemetry.span('reservation.sweep', { parent: null }, async () => {
        telemetry.logger('orders').info({ event: 'reservation.sweep.completed' });
      }),
    );
    expect(logged()[0]).toMatchObject({ requestId: null, traceId: expect.stringMatching(/^[0-9a-f]{32}$/) });
  });
});

describe('a parent from outside', () => {
  it('a parent that asks not to be recorded cannot switch tracing off', async () => {
    const { url, spans } = await collector();
    const { telemetry } = start({ collectorUrl: url });
    const parent = `00-${'a'.repeat(32)}-${'b'.repeat(16)}-00`;
    await telemetry.span('order.place', { parent }, async () => {});
    await telemetry.stop();
    expect(spans()).toHaveLength(1);
  });

  it('a malformed parent starts a new trace', async () => {
    const { telemetry } = start();
    const inside = await telemetry.span('order.place', { parent: 'Abebe' }, async () => telemetry.traceparent());
    expect(inside).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
  });
});

describe('a collector that does not work', () => {
  it.each([
    ['refuses', () => collector((respond) => respond(503))],
    ['redirects', () => collector((respond) => respond(302))],
    ['is absent', async () => ({ url: 'http://127.0.0.1:1/v1/traces' })],
  ])('that %s is logged and costs the caller nothing', async (_, build) => {
    const { url } = await build();
    const { telemetry, logged } = start({ collectorUrl: url });
    await expect(telemetry.span('order.place', {}, async () => 'done')).resolves.toBe('done');
    await expect(telemetry.stop()).resolves.toBeUndefined();
    expect(logged()).toEqual([
      expect.objectContaining({ level: 'warn', event: 'telemetry.export.failed', module: 'telemetry' }),
    ]);
  });

  it('that never answers does not hold up a request or the shutdown', async () => {
    const { url } = await collector(() => {});
    const { telemetry } = start({ collectorUrl: url });
    const work = Array.from({ length: 3000 }, () => telemetry.span('order.place', {}, async () => 'done'));
    await expect(Promise.all(work)).resolves.toHaveLength(3000);
    await expect(telemetry.stop()).resolves.toBeUndefined();
  }, 5000);

  it('spans still exist when no collector is configured', async () => {
    const { telemetry } = start();
    await expect(telemetry.span('order.place', {}, async () => telemetry.traceparent())).resolves.toMatch(
      /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/,
    );
  });
});

it('a vocabulary read at run time does not compile', () => {
  const loaded: string[] = ['abebe'];
  // @ts-expect-error only words written in the code may be registered (R-SEC-010)
  const options: Parameters<typeof startTelemetry<string>>[0] = { ...service, vocabulary: loaded };
  expect(options.vocabulary).toBe(loaded);
});

it('on standard output, every line is written before the process ends', async () => {
  const program = `
    const { startTelemetry } = await import(process.argv[1]);
    const telemetry = startTelemetry(${JSON.stringify({ ...service, vocabulary })});
    const log = telemetry.logger('orders');
    for (let count = 0; count < 2000; count += 1) log.info({ event: 'order.placed', count });
    process.exit(0);
  `;
  const entry = new URL('./index.ts', import.meta.url).href;
  const { stdout } = await promisify(execFile)(process.execPath, ['--input-type=module', '-e', program, entry]);
  const counts = stdout
    .trim()
    .split('\n')
    .map((line) => (JSON.parse(line) as { count: number }).count);
  expect(counts).toEqual(Array.from({ length: 2000 }, (_, count) => count));
});
