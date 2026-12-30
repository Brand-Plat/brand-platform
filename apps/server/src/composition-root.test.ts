import { expect, it } from 'vitest';
import { recordedTelemetry } from '../test/run-http.ts';
import { compose } from './composition-root.ts';

function recordingResources(steps: string[], faults: { open?: string; close?: string } = {}) {
  return ['first', 'second', 'third'].map((name) => async () => {
    if (faults.open === name) throw new Error('planted open failure');
    steps.push(`open ${name}`);
    return {
      name,
      required: true,
      check: async () => undefined,
      close: async () => {
        steps.push(`close ${name}`);
        if (faults.close === name) throw new Error('planted close failure');
      },
    };
  });
}

it('a failed open closes what was opened', async () => {
  const steps: string[] = [];
  const { telemetry } = recordedTelemetry();

  await expect(compose(telemetry, { resources: recordingResources(steps, { open: 'third' }) })).rejects.toThrow(
    'planted open failure',
  );
  expect(steps).toEqual(['open first', 'open second', 'close second', 'close first']);
});

it('a failed module factory closes what was opened', async () => {
  const steps: string[] = [];
  const { telemetry } = recordedTelemetry();
  const broken = () => {
    throw new Error('planted factory failure');
  };

  await expect(compose(telemetry, { resources: recordingResources(steps), modules: [broken] })).rejects.toThrow(
    'planted factory failure',
  );
  expect(steps.slice(3)).toEqual(['close third', 'close second', 'close first']);
});

it('a failed close does not stop the others', async () => {
  const steps: string[] = [];
  const { telemetry, lines } = recordedTelemetry();
  const root = await compose(telemetry, { resources: recordingResources(steps, { close: 'second' }) });

  await expect(root.stop()).rejects.toThrow('a resource did not close');
  expect(steps.slice(3)).toEqual(['close third', 'close second', 'close first']);
  expect(lines().map((line) => line.event)).toEqual(['resource.close.failed']);
});

it('modules come in the order they are listed, after the config module', async () => {
  const { telemetry } = recordedTelemetry();
  const extra = { facade: { extra: true } };
  const root = await compose(telemetry, { modules: [() => extra] });

  expect(root.modules).toHaveLength(2);
  expect(root.modules[0]?.routes?.map(({ operation }) => operation.id)).toEqual(['getHealthLive', 'getHealthReady']);
  expect(root.modules[1]).toBe(extra);
});
