import { operations } from '@repo/contracts';
import * as states from '@repo/contracts/states';
import { pendingStates, problems } from '@repo/errors';
import { describe, expect, it } from 'vitest';
import { recordedTelemetry } from '../test/run-http.ts';
import { compose } from './composition-root.ts';
import { createApp } from './http/app.ts';
import { telemetryVocabulary } from './telemetry-vocabulary.ts';

const words: ReadonlySet<string> = new Set(telemetryVocabulary);
const missing = (wanted: Iterable<string>) => [...wanted].filter((word) => !words.has(word));

describe('the telemetry vocabulary holds', () => {
  it('every order state', () => {
    expect(states.ORDER_STATES.length).toBeGreaterThan(0);
    expect(missing(states.ORDER_STATES)).toEqual([]);
  });

  it('every state of every other machine', () => {
    const machines = Object.entries(states).filter(([name]) => name.endsWith('_MOVES'));
    const named = machines.flatMap(([, moves]) => [...Object.keys(moves), ...Object.values(moves).flat()]);

    expect(machines.length).toBeGreaterThanOrEqual(13);
    expect(missing(named)).toEqual([]);
  });

  it('every problem and pending code', () => {
    expect(missing([...Object.keys(problems), ...Object.keys(pendingStates)])).toEqual([]);
  });

  it('the template of every route Fastify registered', async () => {
    const { telemetry } = recordedTelemetry();
    const app = createApp(telemetry, (await compose(telemetry)).modules);
    const registered: string[] = [];
    app.addHook('onRoute', ({ url }) => void registered.push(url.replace(/:(\w+)/g, '{$1}')));
    await app.ready();

    expect(registered.sort()).toEqual(['/api/health/live', '/api/health/ready']);
    expect(missing(registered)).toEqual([]);
  });
});

it('no later-stage or proposed route template is in the vocabulary', () => {
  const all = Object.values(operations).map((operation) => ({ proposed: false, ...operation }));
  const templates = (stageZero: boolean) =>
    all.filter((o) => (o.stage === '0' && !o.proposed) === stageZero).map(({ path }) => `/api${path}`);
  const builtNow = new Set<string>(templates(true));
  const later = templates(false).filter((template) => !builtNow.has(template));

  expect(later.length).toBeGreaterThan(100);
  expect(later.filter((template) => words.has(template))).toEqual([]);
  expect([...words].filter((word) => word.startsWith('/')).sort()).toEqual([...builtNow].sort());
});
