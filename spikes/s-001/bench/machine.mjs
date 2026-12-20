// AC-15: records the reference machine (CPU, memory, operating system, container runtime) and the limits every run
// uses, in evidence/machine.json. Stops if the machine cannot give the arm and k6 separate CPUs.
// Usage: node spikes/s-001/bench/machine.mjs   (run by the orchestrating session)
import os from 'node:os';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { armLimits, docker, EVIDENCE, readProtocol } from './run.mjs';

const json = (args) => JSON.parse(docker(args).stdout);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const protocol = readProtocol();
  const info = json(['info', '--format', '{{json .}}']);
  const version = json(['version', '--format', '{{json .}}']);
  const machine = {
    recordedAt: new Date().toISOString(),
    host: {
      cpuModel: os.cpus()[0]?.model ?? null,
      logicalCpus: os.cpus().length,
      memoryBytes: os.totalmem(),
      os: { platform: os.platform(), release: os.release(), version: os.version(), arch: os.arch() },
    },
    containerRuntime: {
      client: version.Client?.Version ?? null,
      server: version.Server?.Version ?? null,
      platform: version.Server?.Platform?.Name ?? null,
      operatingSystem: info.OperatingSystem,
      kernel: info.KernelVersion,
      cgroupVersion: info.CgroupVersion,
      vmLogicalCpus: info.NCPU,
      vmMemoryBytes: info.MemTotal,
    },
    limits: { arm: armLimits(protocol), k6CpusetCpus: protocol.k6.cpusetCpus },
    nodeVersionOnHost: process.version,
  };
  writeFileSync(path.join(EVIDENCE, 'machine.json'), `${JSON.stringify(machine, null, 2)}\n`);
  console.log(JSON.stringify(machine, null, 2));
  const cpus = Math.min(machine.host.logicalCpus, info.NCPU);
  if (cpus < protocol.minLogicalCpus) {
    console.error(`only ${cpus} logical CPUs; the arm and k6 need ${protocol.minLogicalCpus}: stop and ask the founder`);
    process.exitCode = 1;
  }
}
