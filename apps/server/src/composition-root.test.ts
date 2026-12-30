import { expect, it } from 'vitest';
import { recordedTelemetry } from '../test/run-http.ts';
import { compose, shippedParts } from './composition-root.ts';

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

  await expect(
    compose(telemetry, { ...shippedParts, resources: recordingResources(steps, { open: 'third' }) }),
  ).rejects.toThrow('planted open failure');
  expect(steps).toEqual(['open first', 'open second', 'close second', 'close first']);
});

it('a failed module factory closes what was opened', async () => {
  const steps: string[] = [];
  const { telemetry } = recordedTelemetry();
  const broken = () => {
    throw new Error('planted factory failure');
  };

  await expect(compose(telemetry, { resources: recordingResources(steps), modules: broken })).rejects.toThrow(
    'planted factory failure',
  );
  expect(steps.slice(3)).toEqual(['close third', 'close second', 'close first']);
});

it('a failed close does not stop the others', async () => {
  const steps: string[] = [];
  const { telemetry, lines } = recordedTelemetry();
  const root = await compose(telemetry, { ...shippedParts, resources: recordingResources(steps, { close: 'second' }) });

  await expect(root.stop()).rejects.toThrow('a resource did not close');
  expect(steps.slice(3)).toEqual(['close third', 'close second', 'close first']);
  expect(lines().map((line) => line.event)).toEqual(['resource.close.failed']);
});

const withJob = (name: string) => ({ modules: () => [{ facade: {}, jobs: [{ name, run: async () => undefined }] }] });

it('a job name of 43 characters is the longest the logs keep', async () => {
  const name = 'a'.repeat(43);
  const { telemetry, lines } = recordedTelemetry();
  const { modules } = await compose(telemetry, { resources: [], ...withJob(name) });
  telemetry.logger('worker').info({ event: `worker.job.${name}.completed` });

  expect(modules[0]?.jobs?.map((job) => job.name)).toEqual([name]);
  expect(lines().map(({ event }) => event)).toEqual([`worker.job.${name}.completed`]);
});

it.each(['a'.repeat(44), 'Upper', 'two__marks'])(
  'the job name %s is reported by its position and closes what was opened',
  async (name) => {
    const steps: string[] = [];
    const { telemetry, lines } = recordedTelemetry();

    await expect(compose(telemetry, { resources: recordingResources(steps), ...withJob(name) })).rejects.toThrow(
      'the name of job 1 ',
    );
    expect(lines()).toMatchObject([{ event: 'job.name.rejected', position: 1 }]);
    expect(steps.slice(3)).toEqual(['close third', 'close second', 'close first']);
  },
);

it('ADR-0054 Decision 3: modules keep the order they are wired in, after those that ship', async () => {
  const { telemetry } = recordedTelemetry();
  const added = { facade: { name: 'added' } };
  const { modules } = await compose(telemetry, {
    ...shippedParts,
    modules: (deps) => [...shippedParts.modules(deps), added],
  });

  expect(modules.map(({ facade }) => facade)).toEqual([{}, added.facade]);
});

it('what ships is the config module, with the health routes', async () => {
  const { telemetry } = recordedTelemetry();
  const { modules } = await compose(telemetry, shippedParts);

  expect(modules.map(({ routes = [] }) => routes.map(({ operation }) => operation.id))).toEqual([
    ['getHealthLive', 'getHealthReady'],
  ]);
});
