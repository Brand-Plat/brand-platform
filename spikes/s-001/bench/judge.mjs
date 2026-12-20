// S-001 rules (3) and (4), applied mechanically (AC-22). Founder decisions of 2026-12-18 (VERIFICATION_LOG.md):
// a percentile passes when arm A's median is at most 20% above arm B's; it is inconclusive when the excess over that
// 20% is less than the larger of the two arms' run-to-run ranges; it fails when the excess is that range or more.
// Usage: node spikes/s-001/bench/judge.mjs   (reads evidence/results.json, prints the verdict)
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ORDER = ['pass', 'inconclusive', 'fail'];

/** The worse of two outcomes: fail over inconclusive over pass. */
export const worst = (x, y) => ORDER[Math.max(ORDER.indexOf(x), ORDER.indexOf(y))];

/** One percentile. Compared as a·5 against b·6 so that exactly 20% is not lost to floating point. */
export function judgePercentile({ a, b, rangeA, rangeB }) {
  if (a * 5 <= b * 6) return 'pass';
  const excess = a - (b * 6) / 5;
  return excess < Math.max(rangeA, rangeB) ? 'inconclusive' : 'fail';
}

/**
 * The benchmark criterion. A failed run fails that arm's benchmark (plan (2)); it counts against arm A only if arm B
 * met it, and both failing is inconclusive (rule (4)). When arm A met it, the percentile rule decides.
 */
export function judgeBenchmark({ a, b }) {
  if (!a.benchmarkPassed && !b.benchmarkPassed) {
    return { p95: null, p99: null, result: 'inconclusive', reason: 'both arms failed a run' };
  }
  if (!a.benchmarkPassed) return { p95: null, p99: null, result: 'fail', reason: 'arm A failed a run; arm B did not' };
  const p95 = judgePercentile({ a: a.p95.median, b: b.p95.median, rangeA: a.p95.range, rangeB: b.p95.range });
  const p99 = judgePercentile({ a: a.p99.median, b: b.p99.median, rangeA: a.p99.range, rangeB: b.p99.range });
  return { p95, p99, result: worst(p95, p99), reason: 'rule (3), worst of p95 and p99' };
}

/**
 * Rule (4). criteria: [{ id, a, b }] with 'met' | 'not met' | 'inconclusive'. ADR-0004 stands only if no criterion
 * counts against arm A, nothing is inconclusive and the benchmark passes; ADR-0005 also needs the nestjs-zod check,
 * whose failure alone affects ADR-0005 only.
 */
export function outcome({ criteria, nestjsZod, benchmark }) {
  const against = criteria.filter((c) => c.a === 'not met' && c.b === 'met').map((c) => c.id);
  const inconclusive = criteria
    .filter((c) => c.a === 'inconclusive' || (c.a === 'not met' && c.b !== 'met'))
    .map((c) => c.id);
  let adr0004 = 'stands';
  if (against.length > 0 || benchmark === 'fail') adr0004 = 'changes';
  else if (inconclusive.length > 0 || benchmark === 'inconclusive') adr0004 = 'inconclusive';
  const adr0005 = nestjsZod === 'failed' ? 'changes' : adr0004;
  return { adr0004, adr0005, against, inconclusive };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const results = JSON.parse(readFileSync(path.join(here, '../evidence/results.json'), 'utf8'));
  const benchmark = judgeBenchmark(results.arms);
  const verdict = outcome({ criteria: results.criteria, nestjsZod: results.nestjsZod, benchmark: benchmark.result });
  console.log(JSON.stringify({ benchmark, ...verdict }, null, 2));
}
