import { expect, it } from 'vitest';
import { recordedTelemetry } from '../../../../test/run-http.ts';
import { compose, shippedParts } from '../../../composition-root.ts';
import { createApp } from '../../../http/app.ts';

type Given = { name: string; required: boolean; works: boolean };

async function appOn(...given: Given[]) {
  const recorded = recordedTelemetry();
  const checked: string[] = [];
  const resources = given.map(({ name, required, works }) => async () => ({
    name,
    required,
    check: async () => {
      checked.push(name);
      if (!works) throw new Error('planted check failure');
    },
    close: async () => undefined,
  }));
  const { modules } = await compose(recorded.telemetry, { ...shippedParts, resources });
  return { ...recorded, checked, app: createApp(recorded.telemetry, modules) };
}

const database = { name: 'database', required: true, works: true };
const cache = { name: 'cache', required: false, works: true };

it('all checks pass: 200 OK', async () => {
  const { app } = await appOn(database, cache);
  const answer = await app.inject('/api/health/ready');

  expect(answer.statusCode).toBe(200);
  expect(answer.json()).toEqual({
    status: 'OK',
    checks: [
      { name: 'database', ok: true },
      { name: 'cache', ok: true },
    ],
  });
});

it('an optional resource fails: 200 DEGRADED', async () => {
  const { app, lines, text } = await appOn(database, { ...cache, works: false });
  const answer = await app.inject('/api/health/ready');

  expect(answer.statusCode).toBe(200);
  expect(answer.json()).toEqual({
    status: 'DEGRADED',
    checks: [
      { name: 'database', ok: true },
      { name: 'cache', ok: false },
    ],
  });
  expect(lines()[0]).toMatchObject({
    event: 'health.check.failed',
    level: 'warn',
    resource: 'cache',
    required: false,
    error: { type: 'Error' },
  });
  expect(text()).not.toContain('planted check failure');
});

it('a required resource fails: 503 SYSTEM_MAINTENANCE', async () => {
  const { app } = await appOn({ ...database, works: false }, cache);
  const answer = await app.inject('/api/health/ready');

  expect(answer.statusCode).toBe(503);
  expect(answer.json()).toMatchObject({ code: 'SYSTEM_MAINTENANCE', traceId: answer.headers['trace-id'] });
  expect(answer.body).not.toContain('database');
});

it('an optional and a required resource fail: 503, whichever comes first', async () => {
  const [brokenCache, brokenDatabase] = [
    { ...cache, works: false },
    { ...database, works: false },
  ];
  const optionalFirst = await (await appOn(brokenCache, brokenDatabase)).app.inject('/api/health/ready');
  const requiredFirst = await (await appOn(brokenDatabase, brokenCache)).app.inject('/api/health/ready');

  expect([optionalFirst.statusCode, requiredFirst.statusCode]).toEqual([503, 503]);
});

it('liveness calls no check', async () => {
  const { app, checked } = await appOn({ ...database, works: false });
  const answer = await app.inject('/api/health/live');

  expect([answer.statusCode, answer.json()]).toEqual([200, { status: 'OK' }]);
  expect(checked).toEqual([]);
});
