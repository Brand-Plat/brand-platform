// S-001 benchmark runner (plan (2); AC-11, AC-15 to AC-21). Run by the orchestrating session only: agents may not run
// docker (founder decision 2026-12-20). Every docker call is in this file; the other scripts import it.
//   node spikes/s-001/bench/run.mjs --build              build both images, pull k6, write the catalogue
//   node spikes/s-001/bench/run.mjs --smoke --arm a|b    ~10 s pipeline check; output in .tmp-s001/bench/smoke, never raw/
//   node spikes/s-001/bench/run.mjs --measured           the 10 measured runs, in protocol.json order, into evidence/raw/
import { spawn, spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { sampleBackground } from './background.mjs';
import { REPO, writeCatalogue } from './dataset.mjs';

export const BENCH = path.dirname(fileURLToPath(import.meta.url));
export const EVIDENCE = path.join(REPO, 'spikes/s-001/evidence');
export const RAW = path.join(EVIDENCE, 'raw');
export const TMP = path.join(REPO, '.tmp-s001/bench');
export const PROTOCOL_FILE = path.join(BENCH, 'protocol.json');
export const ARMS = {
  a: { tag: 's001-arm-a:spike', filter: '@repo/s001-arm-nest', dockerfile: 'apps/server/Dockerfile' },
  b: { tag: 's001-arm-b:spike', filter: '@repo/s001-arm-fastify', dockerfile: 'apps/s001-arm-fastify/Dockerfile' },
};

export const readProtocol = () => JSON.parse(readFileSync(PROTOCOL_FILE, 'utf8'));
export const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
// pnpm is a .cmd shim on Windows, so it needs a shell; docker and git never get one, so their arguments stay intact
const shellFor = (cmd) => cmd === 'pnpm' && process.platform === 'win32';

export function sh(cmd, args, { allowFail = false } = {}) {
  const r = spawnSync(cmd, args, { cwd: REPO, encoding: 'utf8', maxBuffer: 1 << 30, shell: shellFor(cmd) });
  if (r.status !== 0 && !allowFail) {
    throw new Error(`${cmd} ${args.join(' ')} exited ${r.status}\n${r.stderr ?? ''}${r.stdout ?? ''}`);
  }
  return r;
}
export const docker = (args, options) => sh('docker', args, options);

function shAsync(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], shell: shellFor(cmd) });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, out }));
  });
}

/** The command line that produced a file, as HANDOFF.md writes it (AC-21). */
export const commandLine = () =>
  ['node', path.relative(REPO, process.argv[1]).split(path.sep).join('/'), ...process.argv.slice(2)].join(' ');

// ---- build ----------------------------------------------------------------------------------------------------------

export function build() {
  const protocol = readProtocol();
  const images = {};
  for (const [arm, spec] of Object.entries(ARMS)) {
    const stage = path.join(TMP, `image-${arm}`);
    rmSync(stage, { recursive: true, force: true });
    sh('pnpm', ['--filter', spec.filter, 'build']);
    sh('pnpm', ['--filter', spec.filter, 'deploy', '--prod', stage]);
    docker(['build', '--pull', '-f', path.join(REPO, spec.dockerfile), '-t', spec.tag, stage]);
    images[arm] = { tag: spec.tag, id: docker(['image', 'inspect', '--format', '{{.Id}}', spec.tag]).stdout.trim() };
  }
  docker(['pull', protocol.k6.image]);
  const k6 = docker(['image', 'inspect', '--format', '{{index .RepoDigests 0}}', protocol.k6.image]).stdout.trim();
  images.k6 = { tag: protocol.k6.image, digest: k6 };
  if (docker(['network', 'inspect', protocol.network], { allowFail: true }).status !== 0) {
    docker(['network', 'create', protocol.network]);
  }
  mkdirSync(TMP, { recursive: true });
  writeJson(path.join(TMP, 'images.json'), images);
  return images;
}

export function images() {
  const file = path.join(TMP, 'images.json');
  if (!existsSync(file)) throw new Error('no images: run `node spikes/s-001/bench/run.mjs --build` first');
  return readJson(file);
}

// ---- one arm container ----------------------------------------------------------------------------------------------

export function armLimits(protocol) {
  const a = protocol.arm;
  return ['--cpuset-cpus', a.cpusetCpus, '--cpus', a.cpus, '--memory', a.memory, '--memory-swap', a.memorySwap];
}

export async function startArm(arm, protocol = readProtocol()) {
  const a = protocol.arm;
  docker(['rm', '-f', a.containerName], { allowFail: true });
  const env = Object.entries(a.env).flatMap(([k, v]) => ['-e', `${k}=${v}`]);
  const image = images()[arm].id;
  docker(['run', '-d', '--name', a.containerName, '--network', protocol.network, '-p', `127.0.0.1:${a.port}:${a.port}`]
    .concat(armLimits(protocol), env, [image]));
  for (let i = 0; i < 120; i += 1) {
    const ok = await fetch(`http://127.0.0.1:${a.port}/api/health`).then((r) => r.ok, () => false);
    if (ok) return image;
    await sleep(250);
  }
  throw new Error(`arm ${arm} did not become healthy in 30 s:\n${docker(['logs', a.containerName], { allowFail: true }).stdout}`);
}

export const stopArm = (protocol = readProtocol()) =>
  docker(['rm', '-f', protocol.arm.containerName], { allowFail: true });

const catFile = (container, file) => {
  const r = docker(['exec', container, 'cat', file], { allowFail: true });
  return r.status === 0 ? r.stdout.trim() : null;
};

export const parseCpuStat = (text) =>
  text ? Object.fromEntries(text.split('\n').map((l) => l.trim().split(/\s+/)).map(([k, v]) => [k, Number(v)])) : null;

// ---- k6 ---------------------------------------------------------------------------------------------------------------

export function vusFor(rate, vus) {
  return {
    pre: Math.max(vus.minPreAllocated, Math.ceil(rate * vus.preAllocatedPerRate)),
    max: Math.max(vus.minMax, Math.ceil(rate * vus.maxPerRate)),
  };
}

/** The values load.k6.js reads from __ENV: the rate, the durations and the payload rules from protocol.json. */
export function k6Env({ protocol, runId, rate, warmupSeconds, durationSeconds }) {
  const p = protocol.payload;
  const vus = vusFor(rate, protocol.vus);
  return {
    BASE_URL: `http://${protocol.arm.containerName}:${protocol.arm.port}`,
    RUN_ID: runId,
    RATE: rate,
    WARMUP_SECONDS: warmupSeconds,
    DURATION_SECONDS: durationSeconds,
    PRE_VUS: vus.pre,
    MAX_VUS: vus.max,
    SEED: p.seed,
    LINES: p.linesPerOrder,
    QTY_MIN: p.quantityMin,
    QTY_MAX: p.quantityMax,
    PIN_LAT: p.deliveryPin.lat,
    PIN_LNG: p.deliveryPin.lng,
  };
}

function k6Args({ protocol, runId, rate, warmupSeconds, durationSeconds, outDir }) {
  const env = k6Env({ protocol, runId, rate, warmupSeconds, durationSeconds });
  const mount = (source, target, ro) => ['--mount', `type=bind,source=${source},target=${target}${ro ? ',readonly' : ''}`];
  const script =
    'k6 run --quiet --out csv=/out/samples.csv /scripts/load.k6.js; code=$?; ' +
    'cat /sys/fs/cgroup/cpu.stat > /out/k6-cpu.stat; exit $code';
  return ['run', '--rm', '--name', 's001-k6', '--network', protocol.network, '--cpuset-cpus', protocol.k6.cpusetCpus]
    .concat(mount(path.join(TMP, 'data'), '/data', true), mount(BENCH, '/scripts', true), mount(outDir, '/out', false))
    .concat(Object.entries(env).flatMap(([k, v]) => ['-e', `${k}=${v}`]))
    .concat(['--entrypoint', 'sh', images().k6.digest, '-c', script]);
}

/** Per-second aggregates of the measured scenario's request durations and statuses, from k6's CSV output (AC-19). */
export async function perSecond(csvFile) {
  const seconds = new Map();
  let cols = null;
  for await (const line of createInterface({ input: createReadStream(csvFile) })) {
    const f = line.split(',');
    if (!cols) {
      cols = Object.fromEntries(f.map((name, i) => [name, i]));
      continue;
    }
    if (f[cols.metric_name] !== 'http_req_duration' || f[cols.scenario] !== 'measured') continue;
    const second = Math.floor(Number(f[cols.timestamp]));
    const entry = seconds.get(second) ?? { values: [], statuses: {} };
    entry.values.push(Number(f[cols.metric_value]));
    const status = f[cols.status];
    entry.statuses[status] = (entry.statuses[status] ?? 0) + 1;
    seconds.set(second, entry);
  }
  const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)];
  return [...seconds.entries()]
    .sort(([x], [y]) => x - y)
    .map(([second, { values, statuses }]) => {
      const sorted = values.sort((x, y) => x - y);
      const sum = sorted.reduce((s, v) => s + v, 0);
      return {
        second,
        count: sorted.length,
        meanMs: sum / sorted.length,
        p95Ms: pct(sorted, 0.95),
        p99Ms: pct(sorted, 0.99),
        maxMs: sorted[sorted.length - 1],
        statuses,
      };
    });
}

/** Keeps the container log small (AC-19): request lines are counted, every other line is kept as written. */
export function condenseLog(text) {
  const kept = [];
  const counts = {};
  let bodyFields = 0;
  for (const line of text.split('\n').filter(Boolean)) {
    if (/"(lat|lng|body|payload)"\s*:/.test(line)) bodyFields += 1;
    let entry = null;
    try {
      entry = JSON.parse(line);
    } catch {
      entry = null;
    }
    const isRequestLine = entry && (entry.msg === 'incoming request' || entry.msg === 'request completed');
    if (isRequestLine) {
      const key = `${entry.msg} level=${entry.level}${entry.res ? ` status=${entry.res.statusCode}` : ''}`;
      counts[key] = (counts[key] ?? 0) + 1;
    } else kept.push(line);
  }
  kept.push(JSON.stringify({ s001LogSummary: { requestLines: counts, linesWithBodyFields: bodyFields } }));
  return `${kept.join('\n')}\n`;
}

// ---- one run ----------------------------------------------------------------------------------------------------------

export async function runOne({ arm, runId, kind, rate, warmupSeconds, durationSeconds, outDir, background = null }) {
  const protocol = readProtocol();
  const work = path.join(TMP, 'work', runId);
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  mkdirSync(outDir, { recursive: true });
  const startedAt = new Date().toISOString();
  const image = await startArm(arm, protocol);
  const name = protocol.arm.containerName;
  const hasPeak = catFile(name, '/sys/fs/cgroup/memory.peak') !== null;
  let statsPeak = 0;
  const sampler = hasPeak
    ? null
    : setInterval(() => {
        const r = docker(['stats', '--no-stream', '--format', '{{.MemUsage}}', name], { allowFail: true });
        const m = /^([\d.]+)([KMG]i?B)/.exec(r.stdout.trim());
        const unit = { KiB: 2 ** 10, MiB: 2 ** 20, GiB: 2 ** 30, kB: 1e3, MB: 1e6, GB: 1e9 }[m?.[2]] ?? 0;
        if (m) statsPeak = Math.max(statsPeak, Number(m[1]) * unit);
      }, 1000);
  const k6 = await shAsync('docker', k6Args({ protocol, runId, rate, warmupSeconds, durationSeconds, outDir: work }));
  if (sampler) clearInterval(sampler);
  const stats = await fetch(`http://127.0.0.1:${protocol.arm.port}/api/spike-probes/stats`).then((r) => r.json());
  const cgroup = {
    arm: {
      cpuStat: parseCpuStat(catFile(name, '/sys/fs/cgroup/cpu.stat')),
      memoryPeakBytes: hasPeak ? Number(catFile(name, '/sys/fs/cgroup/memory.peak')) : null,
      memoryPeakSource: hasPeak ? 'cgroup memory.peak' : 'memory.peak missing: highest 1 s docker stats sample',
      dockerStatsPeakBytes: hasPeak ? null : statsPeak,
      memoryMaxBytes: Number(catFile(name, '/sys/fs/cgroup/memory.max')),
      cpuMax: catFile(name, '/sys/fs/cgroup/cpu.max'),
    },
    k6: { cpuStat: existsSync(path.join(work, 'k6-cpu.stat')) ? parseCpuStat(readFileSync(path.join(work, 'k6-cpu.stat'), 'utf8')) : null },
  };
  const logs = docker(['logs', name], { allowFail: true });
  stopArm(protocol);
  const summaryFile = path.join(work, 'summary.json');
  const metadata = {
    runId,
    arm,
    kind,
    command: commandLine(),
    gitHead: sh('git', ['rev-parse', 'HEAD']).stdout.trim(),
    startedAt,
    endedAt: new Date().toISOString(),
    rate,
    warmupSeconds,
    durationSeconds,
    image: { tag: ARMS[arm].tag, id: image },
    k6Image: images().k6.digest,
    limits: { arm: armLimits(protocol), k6CpusetCpus: protocol.k6.cpusetCpus },
    env: protocol.arm.env,
    k6ExitCode: k6.code,
    ordersCreated: stats.ordersCreated,
    background,
  };
  writeJson(path.join(outDir, 'metadata.json'), metadata);
  if (existsSync(summaryFile)) writeFileSync(path.join(outDir, 'summary.json'), readFileSync(summaryFile));
  if (existsSync(path.join(work, 'samples.csv'))) {
    writeJson(path.join(outDir, 'per-second.json'), await perSecond(path.join(work, 'samples.csv')));
  }
  writeJson(path.join(outDir, 'cgroup.json'), cgroup);
  writeFileSync(path.join(outDir, 'container.log'), condenseLog(`${logs.stdout}${logs.stderr}`));
  rmSync(work, { recursive: true, force: true });
  if (k6.code !== 0) console.error(k6.out);
  return { metadata, summary: existsSync(path.join(outDir, 'summary.json')) ? readJson(path.join(outDir, 'summary.json')) : null };
}

/** The pass check every run and search step uses: expected status everywhere and the server did the work (AC-17). */
export function runCounts(summary, metadata) {
  const m = summary?.metrics ?? {};
  const count = (name) => m[name]?.values?.count ?? 0;
  const counts = {
    measuredIterations: count('iterations{scenario:measured}'),
    warmupIterations: count('iterations{scenario:warmup}'),
    droppedMeasured: count('dropped_iterations{scenario:measured}'),
    droppedWarmup: count('dropped_iterations{scenario:warmup}'),
    unexpectedMeasured: count('unexpected_responses{scenario:measured}'),
    unexpectedWarmup: count('unexpected_responses{scenario:warmup}'),
    failedMeasured: m['http_req_failed{scenario:measured}']?.values?.passes ?? 0,
    p95Ms: m['http_req_duration{scenario:measured}']?.values?.['p(95)'] ?? null,
    p99Ms: m['http_req_duration{scenario:measured}']?.values?.['p(99)'] ?? null,
    ordersCreated: metadata.ordersCreated,
  };
  const expectedOrders = counts.measuredIterations + counts.warmupIterations;
  const passed =
    summary !== null &&
    metadata.k6ExitCode === 0 &&
    counts.measuredIterations > 0 &&
    counts.unexpectedMeasured + counts.unexpectedWarmup === 0 &&
    counts.failedMeasured === 0 &&
    counts.ordersCreated === expectedOrders;
  return { ...counts, expectedOrders, passed };
}

// ---- commands ---------------------------------------------------------------------------------------------------------

async function smoke(arm) {
  const protocol = readProtocol();
  const s = protocol.smoke;
  const outDir = path.join(TMP, 'smoke', arm);
  rmSync(outDir, { recursive: true, force: true });
  const { metadata, summary } = await runOne({
    arm,
    runId: `smoke-${arm}`,
    kind: 'smoke',
    rate: s.rate,
    warmupSeconds: s.warmupSeconds,
    durationSeconds: s.durationSeconds,
    outDir,
  });
  const counts = runCounts(summary, metadata);
  console.log(JSON.stringify({ smoke: arm, outDir, ...counts }, null, 2));
  return counts.passed ? 0 : 1;
}

async function measured() {
  const protocol = readProtocol();
  if (!Number.isInteger(protocol.rate) || protocol.rate <= 0) {
    throw new Error('protocol.json has no rate: run max-search.mjs and commit the rate first');
  }
  const done = protocol.order.filter((id) => existsSync(path.join(RAW, id)));
  if (done.length > 0) throw new Error(`runs are never repeated; raw output already exists for ${done.join(', ')}`);
  const results = [];
  for (const runId of protocol.order) {
    const background = await sampleBackground(protocol.background.sampleSeconds);
    const { metadata, summary } = await runOne({
      arm: runId[0],
      runId,
      kind: 'measured',
      rate: protocol.rate,
      warmupSeconds: protocol.measured.warmupSeconds,
      durationSeconds: protocol.measured.durationSeconds,
      outDir: path.join(RAW, runId),
      background,
    });
    const counts = runCounts(summary, metadata);
    results.push({ runId, ...counts });
    console.log(JSON.stringify({ runId, passed: counts.passed, p95Ms: counts.p95Ms, p99Ms: counts.p99Ms }));
  }
  return results.every((r) => r.passed) ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const armArg = args[args.indexOf('--arm') + 1];
  let code = 0;
  if (args.includes('--build')) {
    await writeCatalogue(readProtocol().payload.seed, path.join(TMP, 'data/catalogue.json'));
    console.log(JSON.stringify(build(), null, 2));
  } else if (args.includes('--smoke') && (armArg === 'a' || armArg === 'b')) code = await smoke(armArg);
  else if (args.includes('--measured')) code = await measured();
  else {
    console.error('usage: run.mjs --build | --smoke --arm a|b | --measured');
    code = 2;
  }
  process.exitCode = code;
}
