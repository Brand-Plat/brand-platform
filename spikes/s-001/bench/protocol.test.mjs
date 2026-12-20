// S-001 AC-11, AC-15 to AC-21 and AC-26: the benchmark followed protocol.json, and the committed raw output is what
// the HANDOFF.md commands produced. Tests on raw output are skipped until the orchestrating session has committed it.
// Run: node --test spikes/s-001/bench/protocol.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { condenseLog, k6Env, perSecond, runCounts } from './run.mjs';
import { measuredRate, search, stepPassed, withRate } from './max-search.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(here, '../../..');
const EVIDENCE = path.join(here, '../evidence');
const RAW = path.join(EVIDENCE, 'raw');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const protocol = readJson(path.join(here, 'protocol.json'));
const handoff = readFileSync(path.join(here, 'HANDOFF.md'), 'utf8');
const git = (...args) => spawnSync('git', args, { cwd: REPO, encoding: 'utf8' }).stdout.trim();
/** The files git tracks in one run directory: the evidence is what is committed, not what is on this disk. */
const trackedIn = (dir) =>
  git('ls-files', path.relative(REPO, dir).replaceAll('\\', '/'))
    .split('\n')
    .filter(Boolean)
    .map((f) => path.posix.basename(f))
    .sort();

const hasRaw = existsSync(RAW) && readdirSync(RAW).length > 0;
const NO_RAW = !hasRaw && 'S-001: no raw output until the orchestrating session runs the benchmark';
const runs = hasRaw ? protocol.order.map((id) => ({ id, dir: path.join(RAW, id), meta: readJson(path.join(RAW, id, 'metadata.json')) })) : [];
const handoffCommands = (/```sh\n([\s\S]*?)```/.exec(handoff)?.[1] ?? '').split('\n').filter(Boolean);
const NODE_ARGS = ['--build', '--smoke --arm a', '--smoke --arm b'];

describe('S-001 AC-21 the hand-off', () => {
  it('S-001 AC-21 HANDOFF.md lists the smoke runs first, then the search, the rate commit, the runs, the probes and the machine', () => {
    const nodeLines = handoffCommands.filter((l) => l.startsWith('node ') || l.startsWith('git commit'));
    assert.deepEqual(
      nodeLines.map((l) => (l.startsWith('git commit') ? 'commit' : l.replace('node spikes/s-001/bench/', ''))),
      [
        `run.mjs ${NODE_ARGS[0]}`,
        `run.mjs ${NODE_ARGS[1]}`,
        `run.mjs ${NODE_ARGS[2]}`,
        'max-search.mjs',
        'commit',
        'run.mjs --measured',
        'probe.mjs --arm a',
        'probe.mjs --arm b',
        'machine.mjs',
        'commit',
      ],
    );
  });

  it('S-001 AC-21 no smoke output under evidence/raw', () => {
    const dirs = existsSync(RAW) ? readdirSync(RAW) : [];
    assert.deepEqual(dirs.filter((d) => !protocol.order.includes(d)), []);
  });

  it('S-001 AC-21 every commit that adds or changes evidence/raw carries the not-the-builder line', () => {
    const commits = git('log', '--format=%H', '--', 'spikes/s-001/evidence/raw').split('\n').filter(Boolean);
    const unlabelled = commits.filter((sha) => !git('show', '-s', '--format=%B', sha).includes("Not the builder's commit"));
    assert.deepEqual(unlabelled, []);
  });

  it("S-001 AC-21 every raw run's metadata command, run id and image digest match a HANDOFF.md command and the image it builds", { skip: NO_RAW }, () => {
    const commands = new Set(handoffCommands);
    const bad = runs.filter((r) => r.meta.runId !== r.id || r.meta.kind !== 'measured' || !commands.has(r.meta.command));
    const imagesPerArm = ['a', 'b'].map((arm) => new Set(runs.filter((r) => r.meta.arm === arm).map((r) => r.meta.image.id)).size);
    assert.deepEqual([bad.map((r) => r.id), imagesPerArm], [[], [1, 1]]);
  });

  it('S-001 AC-21 HANDOFF-RESULTS.md records both smoke runs passing before the measured runs', { skip: NO_RAW }, () => {
    const results = readFileSync(path.join(here, 'HANDOFF-RESULTS.md'), 'utf8');
    const rows = Object.fromEntries(
      [...results.matchAll(/^\| `([^`]+)`[^|]*\| (\d+) \|$/gm)].map((m) => [m[1], Number(m[2])]),
    );
    const nodeCommands = handoffCommands.filter((l) => l.startsWith('node '));
    assert.deepEqual(nodeCommands.map((c) => [c, rows[c]]), nodeCommands.map((c) => [c, 0]));
  });
});

describe('S-001 AC-16 the protocol', () => {
  it('S-001 AC-16 NODE_ENV=production and identical env in both arms', () => {
    const dockerfiles = ['apps/server/Dockerfile', 'apps/s001-arm-fastify/Dockerfile'].map((f) => readFileSync(path.join(REPO, f), 'utf8'));
    assert.deepEqual(
      [protocol.arm.env.NODE_ENV, ...dockerfiles.map((d) => /ENV NODE_ENV=production/.test(d) && /CMD \["node", "dist\/main\.js"\]/.test(d))],
      ['production', true, true],
    );
  });

  it('S-001 AC-16 warm-up samples are excluded', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 's001-'));
    const csv = path.join(dir, 'samples.csv');
    writeFileSync(
      csv,
      [
        'metric_name,timestamp,metric_value,scenario,status',
        'http_req_duration,100,999,warmup,201',
        'http_req_duration,160,10,measured,201',
        'http_req_duration,160,30,measured,201',
        'http_req_waiting,160,5,measured,201',
      ].join('\n'),
    );
    assert.deepEqual(await perSecond(csv), [
      { second: 160, count: 2, meanMs: 20, p95Ms: 30, p99Ms: 30, maxMs: 30, statuses: { 201: 2 } },
    ]);
  });

  it('S-001 AC-16 the k6 summary is judged on the measured scenario only', () => {
    const script = readFileSync(path.join(here, 'load.k6.js'), 'utf8');
    assert.match(script, /'http_req_duration\{scenario:measured\}'/);
  });

  it('S-001 AC-16 the search doubles, then bisects to within the precision', async () => {
    const result = await search(async (rate) => rate <= 1300, { startRate: 250, precision: 0.05 });
    const lowestFailing = Math.min(...result.steps.filter((s) => !s.passed).map((s) => s.rate));
    assert.deepEqual(
      [result.maximum, result.steps.map((s) => s.rate).slice(0, 4), lowestFailing, (lowestFailing - 1250) / 1250 <= 0.05],
      [1250, [250, 500, 1000, 2000], 1312, true],
    );
  });

  it('S-001 AC-16 a first step that fails gives no maximum', async () => {
    assert.equal((await search(async () => false, { startRate: 250, precision: 0.05 })).maximum, null);
  });

  it('S-001 AC-16 the measured rate is half the maximum, rounded down', () => {
    assert.deepEqual([measuredRate(2187), measuredRate(2000), measuredRate(1), measuredRate(null)], [1093, 1000, 0, null]);
  });

  it('S-001 AC-16 a search step with a dropped iteration fails, in either scenario', () => {
    const clean = { passed: true, droppedMeasured: 0, droppedWarmup: 0 };
    assert.deepEqual(
      [stepPassed(clean), stepPassed({ ...clean, droppedMeasured: 1 }), stepPassed({ ...clean, droppedWarmup: 1 }), stepPassed({ ...clean, passed: false })],
      [true, false, false, false],
    );
  });

  it('S-001 AC-16 the committed maximum is the highest passed step and the rate is half of it', { skip: NO_RAW }, () => {
    const max = readJson(path.join(EVIDENCE, 'max-search.json'));
    const passedRates = max.steps.filter((s) => s.passed).map((s) => s.rate);
    const recomputed = max.steps.filter((s) => s.passed !== stepPassed(s)).map((s) => s.rate);
    const failedAbove = max.steps.filter((s) => s.rate > max.maximum).every((s) => !s.passed);
    assert.deepEqual(
      [max.maximum, recomputed, failedAbove, max.rate, protocol.rate],
      [Math.max(...passedRates), [], true, measuredRate(max.maximum), measuredRate(max.maximum)],
    );
  });

  it('S-001 AC-16 the load script gets the payload rules of protocol.json and builds each order from them', () => {
    const env = k6Env({ protocol, runId: 'a1', rate: 100, warmupSeconds: 60, durationSeconds: 300 });
    const p = protocol.payload;
    const offers = Array.from({ length: 50 }, (_, i) => ({ offerId: `offer-${i}`, unitPrice: { amountMinor: 1000 + i, currency: 'ETB' } }));
    const source = readFileSync(path.join(here, 'load.k6.js'), 'utf8')
      .replace(/^import .*$/gm, '')
      .replace(/^export default function \(\)/m, 'function iteration()')
      .replace(/^export (const|function) /gm, '$1 ');
    const k6 = new Function('__ENV', 'open', 'Counter', `${source}\nreturn { orderFor, options };`)(
      Object.fromEntries(Object.entries(env).map(([k, v]) => [k, String(v)])),
      () => JSON.stringify({ offers }),
      class {
        add() {}
      },
    );
    const orders = Array.from({ length: 200 }, (_, i) => k6.orderFor(i));
    const shapes = new Set(orders.map((o) => o.lines.length));
    const quantities = new Set(orders.flatMap((o) => o.lines.map((l) => l.quantity)));
    const totalsMatch = orders.every(
      (o) => o.expectedTotal.amountMinor === o.lines.reduce((s, l) => s + offers.find((x) => x.offerId === l.offerId).unitPrice.amountMinor * l.quantity, 0),
    );
    assert.deepEqual(
      [[...shapes], [...quantities].sort(), orders[0].deliveryPin, totalsMatch, k6.orderFor(7), k6.options.scenarios.measured.rate],
      [[p.linesPerOrder], Array.from({ length: p.quantityMax - p.quantityMin + 1 }, (_, i) => p.quantityMin + i), p.deliveryPin, true, k6.orderFor(7), 100],
    );
    assert.deepEqual([env.SEED, env.LINES, env.QTY_MIN, env.QTY_MAX, env.PIN_LAT, env.PIN_LNG], [p.seed, p.linesPerOrder, p.quantityMin, p.quantityMax, p.deliveryPin.lat, p.deliveryPin.lng]);
  });

  it('S-001 AC-16 setting the rate changes only the rate field, and only once', () => {
    const text = readFileSync(path.join(here, 'protocol.json'), 'utf8');
    const withRateText = protocol.rate === null ? withRate(text, 640) : text;
    const { rate, ...rest } = JSON.parse(withRateText);
    const { rate: _before, ...restBefore } = protocol;
    assert.deepEqual([Number.isInteger(rate), rest], [true, restBefore]);
  });

  it('S-001 AC-16 runs match protocol.json order, rate, durations and payload', { skip: NO_RAW }, () => {
    const seen = runs.map((r) => [r.meta.runId, r.meta.rate, r.meta.warmupSeconds, r.meta.durationSeconds]);
    const expected = protocol.order.map((id) => [id, protocol.rate, protocol.measured.warmupSeconds, protocol.measured.durationSeconds]);
    const starts = runs.map((r) => r.meta.startedAt);
    assert.deepEqual([seen, [...starts].sort()], [expected, starts]);
  });

  it('S-001 AC-16 the commit that sets the rate precedes every raw-output commit and changes only the rate field', { skip: NO_RAW }, () => {
    const protocolCommits = git('log', '--reverse', '--format=%H', '--', 'spikes/s-001/bench/protocol.json').split('\n');
    const rateCommit = protocolCommits.find((sha) => JSON.parse(git('show', `${sha}:spikes/s-001/bench/protocol.json`)).rate !== null);
    const before = JSON.parse(git('show', `${rateCommit}~1:spikes/s-001/bench/protocol.json`));
    const after = JSON.parse(git('show', `${rateCommit}:spikes/s-001/bench/protocol.json`));
    const rawCommits = git('log', '--format=%H', '--', 'spikes/s-001/evidence/raw').split('\n').filter(Boolean);
    const notAfter = rawCommits.filter((sha) => spawnSync('git', ['merge-base', '--is-ancestor', rateCommit, sha], { cwd: REPO }).status !== 0);
    assert.deepEqual([{ ...after, rate: null }, notAfter, after.rate], [before, [], protocol.rate]);
  });
});

describe('S-001 AC-15 and AC-17 limits and work done', () => {
  it('S-001 AC-15 machine facts present and arm limits identical across runs', { skip: NO_RAW }, () => {
    const m = readJson(path.join(EVIDENCE, 'machine.json'));
    const facts = [m.host.cpuModel, m.host.logicalCpus, m.host.memoryBytes, m.host.os.version, m.containerRuntime.server];
    const limits = new Set(runs.map((r) => JSON.stringify(r.meta.limits)));
    assert.deepEqual([facts.every((f) => f !== null && f !== undefined), limits.size, runs[0].meta.limits.k6CpusetCpus], [true, 1, protocol.k6.cpusetCpus]);
  });

  it('S-001 AC-17 the run check fails on an unexpected status, a failed request, a k6 error or missing work', () => {
    const summary = (over = {}) => ({
      metrics: {
        'iterations{scenario:measured}': { values: { count: 100 } },
        'iterations{scenario:warmup}': { values: { count: 20 } },
        'http_req_failed{scenario:measured}': { values: { passes: 0 } },
        ...over,
      },
    });
    const meta = (over = {}) => ({ k6ExitCode: 0, ordersCreated: 120, ...over });
    const count = (c) => ({ values: { count: c } });
    const cases = [
      runCounts(summary(), meta()).passed,
      runCounts(summary({ 'unexpected_responses{scenario:measured}': count(1) }), meta()).passed,
      runCounts(summary({ 'unexpected_responses{scenario:warmup}': count(1) }), meta()).passed,
      runCounts(summary({ 'http_req_failed{scenario:measured}': { values: { passes: 1 } } }), meta()).passed,
      runCounts(summary(), meta({ k6ExitCode: 1 })).passed,
      runCounts(summary(), meta({ ordersCreated: 119 })).passed,
      runCounts(null, meta()).passed,
    ];
    assert.deepEqual(cases, [true, false, false, false, false, false, false]);
  });

  it('S-001 AC-17 created-order count equals measured iterations', { skip: NO_RAW }, () => {
    const mismatched = runs.filter((r) => {
      const m = readJson(path.join(r.dir, 'summary.json')).metrics;
      return r.meta.ordersCreated !== m['iterations{scenario:measured}'].values.count + m['iterations{scenario:warmup}'].values.count;
    });
    assert.deepEqual(mismatched.map((r) => r.id), []);
  });

  it("S-001 AC-11 probe image digest equals every measured run's digest and status is 500 SYSTEM_INTERNAL_ERROR", { skip: NO_RAW }, () => {
    const probes = ['a', 'b'].map((arm) => readJson(path.join(EVIDENCE, `response-probe-arm-${arm}.json`)));
    const digests = probes.map((p) => runs.filter((r) => r.meta.arm === p.arm).every((r) => r.meta.image.id === p.imageId));
    const seen = probes.map((p) => [
      p.status,
      p.body.code,
      p.headers['content-type'].split(';')[0].trim(),
      p.headers['trace-id'] === p.body.traceId,
      'orderId' in p.body,
    ]);
    assert.deepEqual([digests, seen], [
      [true, true],
      [
        [500, 'SYSTEM_INTERNAL_ERROR', 'application/problem+json', true, false],
        [500, 'SYSTEM_INTERNAL_ERROR', 'application/problem+json', true, false],
      ],
    ]);
  });
});

describe('S-001 AC-19, AC-20 and AC-26 raw output', () => {
  it('S-001 AC-19 no committed file under spikes/s-001 exceeds 5 MB', () => {
    const files = git('ls-files', 'spikes/s-001').split('\n').filter(Boolean);
    const big = files.filter((f) => existsSync(path.join(REPO, f)) && statSync(path.join(REPO, f)).size > protocol.maxCommittedFileBytes);
    assert.deepEqual(big, []);
  });

  it('S-001 AC-19 each run directory commits exactly the allowed files', { skip: NO_RAW }, () => {
    const allowed = [...protocol.rawFiles].sort();
    const wrong = runs.map((r) => [r.id, trackedIn(r.dir)]).filter(([, files]) => JSON.stringify(files) !== JSON.stringify(allowed));
    assert.deepEqual(wrong, []);
  });

  it("S-001 AC-20 every run's metadata holds a 10 s background CPU and free-memory sample taken before the run starts", { skip: NO_RAW }, () => {
    const bad = runs.filter((r) => {
      const b = r.meta.background;
      return !b || b.seconds !== protocol.background.sampleSeconds || !(b.endedAt <= r.meta.startedAt) || typeof b.cpuBusyPercent !== 'number' || !b.freeMemoryBytes;
    });
    assert.deepEqual(bad.map((r) => r.id), []);
  });

  it('S-001 AC-26 the log condenser counts request lines and flags body fields', () => {
    const log = [
      '{"level":30,"msg":"Server listening at http://0.0.0.0:3000"}',
      '{"level":30,"msg":"incoming request","req":{"method":"POST"}}',
      '{"level":30,"msg":"request completed","res":{"statusCode":201}}',
      '{"level":30,"msg":"leak","body":{"deliveryPin":{"lat":9}}}',
    ].join('\n');
    const last = JSON.parse(condenseLog(log).trim().split('\n').at(-1));
    assert.deepEqual(last.s001LogSummary, {
      requestLines: { 'incoming request level=30': 1, 'request completed level=30 status=201': 1 },
      linesWithBodyFields: 1,
    });
  });

  it('S-001 AC-26 captured server logs contain no lat or lng field', { skip: NO_RAW }, () => {
    const leaky = runs.filter((r) => {
      if (!trackedIn(r.dir).includes('container.log')) return true;
      const log = readFileSync(path.join(r.dir, 'container.log'), 'utf8');
      return /"(lat|lng)"\s*:/.test(log.split('\n').slice(0, -2).join('\n')) || JSON.parse(log.trim().split('\n').at(-1)).s001LogSummary.linesWithBodyFields !== 0;
    });
    assert.deepEqual(leaky.map((r) => r.id), []);
  });
});
