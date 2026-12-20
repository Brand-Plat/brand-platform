// S-001 AC-17, AC-18 and AC-22: the summary statistics and the founder's pass and outcome rules, applied mechanically.
// Run: node --test spikes/s-001/bench/judge.test.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { judgeBenchmark, judgePercentile, outcome, worst } from './judge.mjs';
import { criteriaResults, criterionResult, median, range, summarizeArms, summarizeRun } from './summarize.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const RESULTS = path.join(here, '../evidence/results.json');
const REPORT = path.join(here, '../REPORT.md');

/** A run as summarize.mjs reads it from raw/: k6 summary metrics, metadata and cgroup readings. */
function rawRun({ runId, p95, p99, unexpected = 0, failed = 0, iterations = 1000, warmup = 200, created, k6ExitCode = 0 }) {
  const count = (c) => ({ values: { count: c } });
  return {
    metadata: {
      runId,
      arm: runId[0],
      kind: 'measured',
      rate: 100,
      k6ExitCode,
      ordersCreated: created ?? iterations + warmup,
      background: { cpuBusyPercent: 3, freeMemoryBytes: { start: 8e9, end: 8e9 } },
      durationSeconds: 300,
      warmupSeconds: 60,
    },
    summary: {
      metrics: {
        'http_req_duration{scenario:measured}': { values: { 'p(95)': p95, 'p(99)': p99 } },
        'iterations{scenario:measured}': count(iterations),
        'iterations{scenario:warmup}': count(warmup),
        'unexpected_responses{scenario:measured}': count(unexpected),
        'http_req_failed{scenario:measured}': { values: { passes: failed } },
      },
    },
    cgroup: {
      arm: { cpuStat: { usage_usec: 90_000_000 }, memoryPeakBytes: 200e6, memoryMaxBytes: 1024 ** 3 },
      k6: { cpuStat: { usage_usec: 60_000_000 } },
    },
  };
}

describe('S-001 AC-22 the relative pass rule (3)', () => {
  it('S-001 AC-22 exactly 20% above passes', () => {
    assert.equal(judgePercentile({ a: 120, b: 100, rangeA: 4, rangeB: 6 }), 'pass');
  });

  it('S-001 AC-22 excess below the larger range is inconclusive', () => {
    assert.equal(judgePercentile({ a: 125, b: 100, rangeA: 3, rangeB: 8 }), 'inconclusive');
  });

  it('S-001 AC-22 the larger of the two ranges is used, whichever arm it belongs to', () => {
    assert.equal(judgePercentile({ a: 125, b: 100, rangeA: 8, rangeB: 3 }), 'inconclusive');
  });

  it('S-001 AC-22 excess equal to the range fails', () => {
    assert.equal(judgePercentile({ a: 128, b: 100, rangeA: 3, rangeB: 8 }), 'fail');
  });

  it('S-001 AC-22 the excess over 20% is judged, not the whole gap', () => {
    assert.equal(judgePercentile({ a: 121, b: 100, rangeA: 2, rangeB: 2 }), 'inconclusive');
  });

  it('S-001 AC-22 worst of p95 and p99 wins', () => {
    assert.deepEqual(
      [worst('pass', 'inconclusive'), worst('fail', 'inconclusive'), worst('pass', 'pass')],
      ['inconclusive', 'fail', 'pass'],
    );
  });

  it('S-001 AC-22 a failing p95 fails the benchmark when p99 passes', () => {
    const verdict = judgeBenchmark({
      a: { benchmarkPassed: true, p95: { median: 200, range: 1 }, p99: { median: 20, range: 1 } },
      b: { benchmarkPassed: true, p95: { median: 100, range: 1 }, p99: { median: 20, range: 1 } },
    });
    assert.deepEqual([verdict.p95, verdict.p99, verdict.result], ['fail', 'pass', 'fail']);
  });

  it('S-001 AC-22 an inconclusive p99 makes the benchmark inconclusive when p95 passes', () => {
    const verdict = judgeBenchmark({
      a: { benchmarkPassed: true, p95: { median: 10, range: 1 }, p99: { median: 125, range: 8 } },
      b: { benchmarkPassed: true, p95: { median: 10, range: 1 }, p99: { median: 100, range: 3 } },
    });
    assert.deepEqual([verdict.p95, verdict.p99, verdict.result], ['pass', 'inconclusive', 'inconclusive']);
  });
});

describe('S-001 AC-22 the outcome rules (4)', () => {
  const met = [{ id: 'AC-5', a: 'met', b: 'met' }];

  it('S-001 AC-22 every criterion met and the benchmark passing keeps both ADRs', () => {
    assert.deepEqual(outcome({ criteria: met, nestjsZod: 'passed', benchmark: 'pass' }), {
      adr0004: 'stands',
      adr0005: 'stands',
      against: [],
      inconclusive: [],
    });
  });

  it('S-001 AC-22 a criterion counts against arm A only if arm B meets it', () => {
    const criteria = [{ id: 'AC-6', a: 'not met', b: 'met' }];
    assert.equal(outcome({ criteria, nestjsZod: 'passed', benchmark: 'pass' }).adr0004, 'changes');
  });

  it('S-001 AC-22 a criterion both arms fail is inconclusive', () => {
    const criteria = [{ id: 'AC-6', a: 'not met', b: 'not met' }];
    assert.equal(outcome({ criteria, nestjsZod: 'passed', benchmark: 'pass' }).adr0004, 'inconclusive');
  });

  it('S-001 AC-22 nestjs-zod failure leaves the ADR-0004 verdict unchanged', () => {
    const result = outcome({ criteria: met, nestjsZod: 'failed', benchmark: 'pass' });
    assert.deepEqual([result.adr0004, result.adr0005], ['stands', 'changes']);
  });

  it('S-001 AC-22 a failing benchmark changes ADR-0005 too when the nestjs-zod check passes', () => {
    const result = outcome({ criteria: met, nestjsZod: 'passed', benchmark: 'fail' });
    assert.deepEqual([result.adr0004, result.adr0005], ['changes', 'changes']);
  });

  it('S-001 AC-22 an inconclusive benchmark makes ADR-0004 inconclusive', () => {
    assert.equal(outcome({ criteria: met, nestjsZod: 'passed', benchmark: 'inconclusive' }).adr0004, 'inconclusive');
  });
});

describe('S-001 AC-22 criteria derived from the checks', () => {
  const pass = (check) => ({ check, passed: true });
  const allPassing = () =>
    Object.fromEntries(['AC-5', 'AC-6', 'AC-7', 'AC-8', 'AC-9', 'AC-10'].map((id) => [id, { a: [pass(`S-001 ${id} x`)], b: [pass(`S-001 ${id} x`)] }]));
  const probe = { status: 500, body: { code: 'SYSTEM_INTERNAL_ERROR' } };
  const verdict = (checks) => {
    const criteria = criteriaResults(checks, { a: probe, b: probe });
    return { ...outcome({ criteria, nestjsZod: 'passed', benchmark: 'pass' }), criteria };
  };

  it('S-001 AC-22 a failing check in arm A changes the criterion and the verdict', () => {
    const checks = allPassing();
    const before = verdict(checks);
    checks['AC-6'].a = [{ check: 'S-001 AC-6 x', passed: false }];
    const after = verdict(checks);
    assert.deepEqual(
      [before.adr0004, before.against, after.criteria.find((c) => c.id === 'AC-6').a, after.adr0004, after.against],
      ['stands', [], 'not met', 'changes', ['AC-6']],
    );
  });

  it('S-001 AC-22 a passing gap test makes the criterion not met, and in both arms inconclusive', () => {
    const checks = allPassing();
    for (const arm of ['a', 'b']) checks['AC-8'][arm].push(pass('S-001 AC-8 gap: an unknown route gets JSON'));
    const result = verdict(checks);
    assert.deepEqual([result.criteria.find((c) => c.id === 'AC-8').a, result.adr0004, result.inconclusive], ['not met', 'inconclusive', ['AC-8']]);
  });

  it('S-001 AC-22 a criterion with no checks is inconclusive, and a failing gap test does not count', () => {
    assert.deepEqual(
      [criterionResult([]), criterionResult([pass('S-001 AC-9 x'), { check: 'S-001 AC-9 gap: y', passed: false }])],
      ['inconclusive', 'met'],
    );
  });

  it('S-001 AC-22 the recorded checks name every AC-8 to AC-10 test of each arm', () => {
    const recorded = JSON.parse(readFileSync(path.join(here, '../evidence/criteria-checks.json'), 'utf8'));
    const files = { a: 'apps/server/src/orders.test.ts', b: 'apps/s001-arm-fastify/src/orders.test.ts' };
    const rows = Object.entries(files).map(([arm, file]) => {
      const source = readFileSync(path.join(here, '../../..', file), 'utf8');
      const inSource = [...source.matchAll(/it\('(S-001 AC-(?:8|9|10)\b[^']*)'/g)].map((m) => m[1]).sort();
      const inRecord = ['AC-8', 'AC-9', 'AC-10'].flatMap((id) => recorded[id][arm].map((c) => c.check)).sort();
      return [arm, inRecord.length > 0 && JSON.stringify(inSource) === JSON.stringify(inRecord)];
    });
    assert.deepEqual(rows, [['a', true], ['b', true]]);
  });
});

describe('S-001 AC-17 failed runs', () => {
  it('S-001 AC-17 one unexpected status fails the run and the arm', () => {
    const runs = ['a1', 'a2', 'a3', 'a4', 'a5'].map((runId) => rawRun({ runId, p95: 10, p99: 20 }));
    runs[2] = rawRun({ runId: 'a3', p95: 10, p99: 20, unexpected: 1 });
    const arms = summarizeArms(runs.map(summarizeRun));
    assert.deepEqual([arms.a.failedRuns, arms.a.benchmarkPassed], [['a3'], false]);
  });

  it('S-001 AC-17 fewer created orders than iterations fails the run', () => {
    assert.equal(summarizeRun(rawRun({ runId: 'b1', p95: 10, p99: 20, created: 1199 })).passed, false);
  });

  it('S-001 AC-17 a failed HTTP request fails the run and counts as an error', () => {
    const run = summarizeRun(rawRun({ runId: 'a1', p95: 10, p99: 20, failed: 2 }));
    assert.deepEqual([run.passed, run.errors], [false, 2]);
  });

  it('S-001 AC-17 a k6 exit code other than 0 fails the run', () => {
    assert.equal(summarizeRun(rawRun({ runId: 'a1', p95: 10, p99: 20, k6ExitCode: 99 })).passed, false);
  });

  it('S-001 AC-17 a clean run passes', () => {
    assert.equal(summarizeRun(rawRun({ runId: 'a1', p95: 10, p99: 20 })).passed, true);
  });

  it('S-001 AC-17 a repeated run id is rejected', () => {
    const runs = [rawRun({ runId: 'a1', p95: 1, p99: 2 }), rawRun({ runId: 'a1', p95: 1, p99: 2 })];
    assert.throws(() => summarizeArms(runs.map(summarizeRun)), /a1 appears more than once/);
  });

  it('S-001 AC-17 an arm with a failed run fails the benchmark when arm B passes', () => {
    const verdict = judgeBenchmark({
      a: { benchmarkPassed: false, p95: { median: 10, range: 1 }, p99: { median: 20, range: 1 } },
      b: { benchmarkPassed: true, p95: { median: 10, range: 1 }, p99: { median: 20, range: 1 } },
    });
    assert.equal(verdict.result, 'fail');
  });

  it('S-001 AC-17 both arms failing a run makes the benchmark inconclusive', () => {
    const verdict = judgeBenchmark({
      a: { benchmarkPassed: false, p95: { median: 10, range: 1 }, p99: { median: 20, range: 1 } },
      b: { benchmarkPassed: false, p95: { median: 10, range: 1 }, p99: { median: 20, range: 1 } },
    });
    assert.equal(verdict.result, 'inconclusive');
  });
});

describe('S-001 AC-18 the summary', () => {
  it('S-001 AC-18 summary medians and ranges recompute from raw', () => {
    const p95s = [12, 10, 15, 11, 13];
    const runs = p95s.map((p95, i) => summarizeRun(rawRun({ runId: `b${i + 1}`, p95, p99: p95 * 2 })));
    const b = summarizeArms(runs).b;
    assert.deepEqual([b.p95.median, b.p95.range, b.p99.median, b.p99.range], [12, 5, 24, 10]);
  });

  it('S-001 AC-18 median and range of an even count', () => {
    assert.deepEqual([median([4, 1, 3, 2]), range([4, 1, 3, 2])], [2.5, 3]);
  });

  it('S-001 AC-18 the committed results recompute from the committed raw output', { skip: !existsSync(RESULTS) && 'S-001: no results.json until the benchmark has run' }, async () => {
    const { summarizeFromRaw } = await import('./summarize.mjs');
    assert.deepEqual(summarizeFromRaw(), JSON.parse(readFileSync(RESULTS, 'utf8')));
  });

  it('S-001 AC-18 report tables equal results.json', { skip: !existsSync(RESULTS) && 'S-001: no results.json until the benchmark has run' }, async () => {
    const { reportTables } = await import('./summarize.mjs');
    const report = readFileSync(REPORT, 'utf8');
    assert.ok(report.includes(reportTables(JSON.parse(readFileSync(RESULTS, 'utf8')))), 'REPORT.md tables differ from results.json');
  });

  it("S-001 AC-22 the report's criteria rows match results.json", { skip: !existsSync(RESULTS) && 'S-001: no results.json until the benchmark has run' }, () => {
    const report = readFileSync(REPORT, 'utf8');
    const { criteria } = JSON.parse(readFileSync(RESULTS, 'utf8'));
    // each arm cell of the "Pass criteria" row named (AC-n) starts with that arm's result, bold marks aside
    const cells = (id) => {
      const row = report.split('\n').find((line) => line.startsWith('|') && line.includes(`(${id})`));
      return row ? row.split('|').slice(2, 4).map((cell) => cell.replaceAll('**', '').trim()) : [];
    };
    const found = criteria.map((c) => [c.id, cells(c.id).map((cell, i) => cell.startsWith([c.a, c.b][i]))]);
    assert.deepEqual(found, criteria.map((c) => [c.id, [true, true]]));
  });
});
