// S-001 AC-18: per-run and per-arm statistics from evidence/raw/, written to evidence/results.json. The output holds
// no time of its own, so the same raw output always gives the same file (judge.test.mjs recomputes it).
// Usage: node spikes/s-001/bench/summarize.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { judgeBenchmark } from './judge.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE = path.join(here, '../evidence');
const RAW = path.join(EVIDENCE, 'raw');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const protocol = () => readJson(path.join(here, 'protocol.json'));

export function median(values) {
  const s = [...values].sort((x, y) => x - y);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
export const range = (values) => Math.max(...values) - Math.min(...values);

const count = (metrics, name) => metrics[name]?.values?.count ?? 0;
const share = (usec, seconds, cpus) => Math.round((usec / 1e6 / (seconds * cpus)) * 1000) / 1000;

/** The limiting resource of one run, from the shares of each limit used (protocol.json `limiter`). */
export function limiter({ armCpuShare, armMemoryShare, k6CpuShare }, rules = protocol().limiter) {
  if (k6CpuShare !== null && k6CpuShare >= rules.k6CpuShare) return 'k6 saturated (load generator)';
  if (armCpuShare >= rules.armCpuShare) return 'arm CPU';
  if (armMemoryShare >= rules.armMemoryShare) return 'arm memory';
  return 'no limit reached at this rate';
}

/** One run from its raw files: { metadata, summary, cgroup }. */
export function summarizeRun({ metadata, summary, cgroup }) {
  const m = summary?.metrics ?? {};
  const seconds = metadata.warmupSeconds + metadata.durationSeconds;
  const measuredIterations = count(m, 'iterations{scenario:measured}');
  const expectedOrders = measuredIterations + count(m, 'iterations{scenario:warmup}');
  const unexpected = count(m, 'unexpected_responses{scenario:measured}') + count(m, 'unexpected_responses{scenario:warmup}');
  const failed = m['http_req_failed{scenario:measured}']?.values?.passes ?? 0;
  const memoryPeakBytes = cgroup.arm.memoryPeakBytes ?? cgroup.arm.dockerStatsPeakBytes;
  const shares = {
    armCpuShare: share(cgroup.arm.cpuStat?.usage_usec ?? 0, seconds, 2),
    armMemoryShare: Math.round((memoryPeakBytes / cgroup.arm.memoryMaxBytes) * 1000) / 1000,
    k6CpuShare: cgroup.k6.cpuStat ? share(cgroup.k6.cpuStat.usage_usec, seconds, 4) : null,
  };
  return {
    runId: metadata.runId,
    arm: metadata.arm,
    rate: metadata.rate,
    p95Ms: m['http_req_duration{scenario:measured}']?.values?.['p(95)'] ?? null,
    p99Ms: m['http_req_duration{scenario:measured}']?.values?.['p(99)'] ?? null,
    measuredIterations,
    droppedIterations: count(m, 'dropped_iterations{scenario:measured}'),
    errors: unexpected + failed,
    ordersCreated: metadata.ordersCreated,
    expectedOrders,
    passed: summary !== null && metadata.k6ExitCode === 0 && unexpected + failed === 0 && metadata.ordersCreated === expectedOrders,
    cpuSeconds: Math.round((cgroup.arm.cpuStat?.usage_usec ?? 0) / 1e4) / 100,
    memoryPeakBytes,
    memoryPeakSource: cgroup.arm.memoryPeakBytes === null ? 'docker stats' : 'cgroup memory.peak',
    ...shares,
    limiter: limiter(shares),
    background: metadata.background,
  };
}

const stat = (values) => ({ median: median(values), range: range(values), runs: values });

function mostCommon(values) {
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null;
}

/** Per-arm medians and ranges of each run's p95 and p99, errors, CPU time, peak memory and limiter. */
export function summarizeArms(runs) {
  const seen = new Set();
  for (const r of runs) {
    if (seen.has(r.runId)) throw new Error(`run ${r.runId} appears more than once; runs are never repeated`);
    seen.add(r.runId);
  }
  const arms = {};
  for (const arm of ['a', 'b']) {
    const own = runs.filter((r) => r.arm === arm);
    if (own.length === 0) continue;
    const failedRuns = own.filter((r) => !r.passed).map((r) => r.runId);
    arms[arm] = {
      runs: own.map((r) => r.runId),
      p95: stat(own.map((r) => r.p95Ms)),
      p99: stat(own.map((r) => r.p99Ms)),
      errors: own.reduce((s, r) => s + r.errors, 0),
      cpuSeconds: { total: Math.round(own.reduce((s, r) => s + r.cpuSeconds, 0) * 100) / 100, runs: own.map((r) => r.cpuSeconds) },
      memoryPeakBytes: Math.max(...own.map((r) => r.memoryPeakBytes)),
      limiter: mostCommon(own.map((r) => r.limiter)),
      failedRuns,
      benchmarkPassed: failedRuns.length === 0,
    };
  }
  return arms;
}

/**
 * The functional pass criteria per arm, with their evidence. AC-5 to AC-10 are derived from the checks that
 * criteria.mjs ran (evidence/criteria-checks.json); AC-11 is read from the probe files of the measured images.
 */
export const CRITERIA = [
  { id: 'AC-5', text: 'OpenAPI 3.1 generated without boot errors', evidence: ['evidence/openapi-arm-a.json', 'evidence/openapi-arm-b.json'] },
  { id: 'AC-6', text: 'nested schemas as named components', evidence: ['checks/openapi.test.mjs'] },
  { id: 'AC-7', text: 'clients type 201 and the 422/409 problem union', evidence: ['../../packages/s001-clients/src/clients.test-d.ts'] },
  { id: 'AC-8', text: 'global handler emits problem+json with the trace id', evidence: ['evidence/problem-422-arm-a.http', 'evidence/problem-422-arm-b.http'] },
  { id: 'AC-9', text: 'schema-breaking request gets 422 problem+json', evidence: ['../../apps/server/src/orders.test.ts', '../../apps/s001-arm-fastify/src/orders.test.ts'] },
  { id: 'AC-10', text: 'responses pass through the schema', evidence: ['../../apps/server/src/orders.test.ts', '../../apps/s001-arm-fastify/src/orders.test.ts'] },
  { id: 'AC-11', text: 'response validation ran in the measured build', evidence: ['evidence/response-probe-arm-a.json', 'evidence/response-probe-arm-b.json'] },
];

const isGap = (check) => / gap: /.test(check);

/**
 * One arm's result for one criterion from its checks: met when it has at least one check, every check passes and no
 * "gap:" test passes. A passing gap test pins behaviour the criterion forbids (the AC-8 unknown-route 404, founder
 * decision 2026-12-20), so it makes the criterion not met. No checks at all is inconclusive.
 */
export function criterionResult(checks) {
  const proper = (checks ?? []).filter((c) => !isGap(c.check));
  if (proper.length === 0) return 'inconclusive';
  const gapShown = (checks ?? []).some((c) => isGap(c.check) && c.passed);
  return proper.every((c) => c.passed) && !gapShown ? 'met' : 'not met';
}

/** The criteria rows: AC-5 to AC-10 from the recorded checks, AC-11 from the probe files. */
export function criteriaResults(checks, probes) {
  const probe = (p) => (p === null ? 'inconclusive' : p.status === 500 && p.body.code === 'SYSTEM_INTERNAL_ERROR' ? 'met' : 'not met');
  return CRITERIA.map((c) => {
    if (c.id === 'AC-11') return { ...c, a: probe(probes.a), b: probe(probes.b) };
    const own = checks[c.id] ?? { a: [], b: [] };
    const count = (arm) => ({ passed: own[arm].filter((x) => x.passed).length, total: own[arm].length });
    return { ...c, a: criterionResult(own.a), b: criterionResult(own.b), checks: { a: count('a'), b: count('b') } };
  });
}

function readCriteria() {
  const probeFile = (arm) => path.join(EVIDENCE, `response-probe-arm-${arm}.json`);
  const probes = Object.fromEntries(['a', 'b'].map((arm) => [arm, existsSync(probeFile(arm)) ? readJson(probeFile(arm)) : null]));
  const checksFile = path.join(EVIDENCE, 'criteria-checks.json');
  return criteriaResults(existsSync(checksFile) ? readJson(checksFile) : {}, probes);
}

function readRun(runId) {
  const dir = path.join(RAW, runId);
  const opt = (name) => (existsSync(path.join(dir, name)) ? readJson(path.join(dir, name)) : null);
  return { metadata: readJson(path.join(dir, 'metadata.json')), summary: opt('summary.json'), cgroup: readJson(path.join(dir, 'cgroup.json')) };
}

export function summarizeFromRaw() {
  const p = protocol();
  const missing = p.order.filter((id) => !existsSync(path.join(RAW, id, 'metadata.json')));
  if (missing.length > 0) throw new Error(`raw output is missing for ${missing.join(', ')}`);
  const runs = p.order.map((id) => summarizeRun(readRun(id)));
  const arms = summarizeArms(runs);
  const versions = readJson(path.join(EVIDENCE, 'versions.json'));
  return {
    rate: p.rate,
    order: p.order,
    runs,
    arms,
    benchmark: judgeBenchmark(arms),
    criteria: readCriteria(),
    nestjsZod: versions.result?.nestjsZodDeclaresCurrentNestMajor === true ? 'passed' : 'failed',
  };
}

const ms = (v) => (v === null ? 'n/a' : v.toFixed(2));
const mib = (v) => (v / 2 ** 20).toFixed(1);

/** The REPORT.md tables, generated from results.json so the report cannot drift from it (AC-18, AC-20). */
export function reportTables(results) {
  const arm = (k) => results.arms[k];
  const lines = [
    '| Arm | p95 median (ms) | p95 range | p99 median (ms) | p99 range | Errors | CPU time (s) | Peak memory (MiB) | Limiting resource | Failed runs |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...['a', 'b'].map(
      (k) =>
        `| ${k.toUpperCase()} | ${ms(arm(k).p95.median)} | ${ms(arm(k).p95.range)} | ${ms(arm(k).p99.median)} | ${ms(arm(k).p99.range)} | ${arm(k).errors} | ${arm(k).cpuSeconds.total} | ${mib(arm(k).memoryPeakBytes)} | ${arm(k).limiter} | ${arm(k).failedRuns.join(', ') || 'none'} |`,
    ),
    '',
    '| Run | p95 (ms) | p99 (ms) | Iterations | Dropped | Errors | Orders created | CPU (s) | Peak memory (MiB) | Background CPU (%) | Free memory before (MiB) | Passed |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|',
    ...results.runs.map(
      (r) =>
        `| ${r.runId} | ${ms(r.p95Ms)} | ${ms(r.p99Ms)} | ${r.measuredIterations} | ${r.droppedIterations} | ${r.errors} | ${r.ordersCreated} | ${r.cpuSeconds} | ${mib(r.memoryPeakBytes)} | ${r.background?.cpuBusyPercent ?? 'n/a'} | ${r.background ? mib(r.background.freeMemoryBytes.start) : 'n/a'} | ${r.passed ? 'yes' : 'no'} |`,
    ),
  ];
  return lines.join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const results = summarizeFromRaw();
  writeFileSync(path.join(EVIDENCE, 'results.json'), `${JSON.stringify(results, null, 2)}\n`);
  console.log(reportTables(results));
}
