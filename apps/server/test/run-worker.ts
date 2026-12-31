import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { shippedParts } from '../src/composition-root.ts';
import type { Job, ModuleDeps } from '../src/module.ts';
import { main } from '../src/worker.ts';
import { printingResources } from './run-http.ts';

const print = (text: string) => void process.stdout.write(`${text}\n`);

const jobs = ({ logger }: ModuleDeps): Job[] => [
  {
    name: 'example',
    run: async (signal) => {
      logger('config').info({ event: 'example.job.running' });
      if (process.env.IGNORE_SIGNAL) return new Promise(() => undefined);
      await once(signal, 'abort');
      await sleep(100);
      print(`listeners ${process.getActiveResourcesInfo().filter((name) => name === 'TCPServerWrap').length}`);
      print('job finished');
    },
  },
  {
    name: 'failing',
    run: async () => {
      throw new Error('planted job failure');
    },
  },
];

await main(
  process.env,
  {
    resources: printingResources(0),
    modules: (deps) => [...shippedParts.modules(deps), { facade: {}, jobs: jobs(deps) }],
  },
  Number(process.env.TIMEOUT_MS) || undefined,
);
