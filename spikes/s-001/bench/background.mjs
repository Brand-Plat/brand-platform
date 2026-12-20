// The machine's background load, sampled outside the containers before each measured run (AC-20): host CPU busy
// share from os.cpus() deltas over the sample, and free memory at the start and the end.
// Usage: node spikes/s-001/bench/background.mjs [seconds]
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

function cpuTotals() {
  return os.cpus().reduce(
    (sum, cpu) => {
      const t = cpu.times;
      const all = t.user + t.nice + t.sys + t.idle + t.irq;
      return { busy: sum.busy + all - t.idle, all: sum.all + all };
    },
    { busy: 0, all: 0 },
  );
}

/** Busy share of all logical CPUs between two os.cpus() readings, rounded to 0.1%. */
export function busyPercent(before, after) {
  const all = after.all - before.all;
  return all <= 0 ? 0 : Math.round(((after.busy - before.busy) / all) * 1000) / 10;
}

export async function sampleBackground(seconds = 10) {
  const startedAt = new Date().toISOString();
  const freeAtStart = os.freemem();
  const before = cpuTotals();
  await sleep(seconds * 1000);
  const after = cpuTotals();
  return {
    startedAt,
    endedAt: new Date().toISOString(),
    seconds,
    cpuBusyPercent: busyPercent(before, after),
    logicalCpus: os.cpus().length,
    freeMemoryBytes: { start: freeAtStart, end: os.freemem() },
    totalMemoryBytes: os.totalmem(),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(await sampleBackground(Number(process.argv[2] ?? 10)), null, 2));
}
