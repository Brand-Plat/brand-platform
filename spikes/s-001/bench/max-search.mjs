// Arm B's maximum throughput (S-001 plan (2), AC-16): the highest constant arrival rate it sustains with zero errors,
// zero unexpected statuses and zero dropped iterations, on the same limits as the measured runs. The rate doubles from
// protocol.maxSearch.startRate until a step fails, then bisection narrows the gap to within the stated precision.
// Writes evidence/max-search.json and sets only `rate` (the maximum halved, rounded down) in protocol.json.
// Usage: node spikes/s-001/bench/max-search.mjs   (run by the orchestrating session, after run.mjs --build)
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EVIDENCE, PROTOCOL_FILE, readProtocol, runCounts, runOne, TMP } from './run.mjs';

/** A step passes only if every request returned its expected status and no iteration was dropped. */
export const stepPassed = (c) => c.passed && c.droppedMeasured === 0 && c.droppedWarmup === 0;

/** The measured rate: half of arm B's maximum, rounded down (founder decision, 2026-12-18); none without a maximum. */
export const measuredRate = (maximum) => (maximum === null ? null : Math.floor(maximum / 2));

/**
 * The search itself, separate from docker so judge.test.mjs-style tests can drive it with a fake `tryRate`.
 * Returns { maximum, steps } where maximum is null when the first step fails.
 */
export async function search(tryRate, { startRate, precision }) {
  const steps = [];
  const attempt = async (rate) => {
    const passed = await tryRate(rate);
    steps.push({ rate, passed });
    return passed;
  };
  if (!(await attempt(startRate))) return { maximum: null, steps };
  let good = startRate;
  let bad = null;
  while (bad === null) {
    const next = good * 2;
    if (await attempt(next)) good = next;
    else bad = next;
  }
  while ((bad - good) / good > precision) {
    const mid = Math.floor((good + bad) / 2);
    if (await attempt(mid)) good = mid;
    else bad = mid;
  }
  return { maximum: good, steps };
}

/** Only `rate` changes in protocol.json (AC-16). */
export function withRate(protocolText, rate) {
  const protocol = JSON.parse(protocolText);
  if (protocol.rate !== null) throw new Error(`protocol.json already has rate ${protocol.rate}; the rate is set once`);
  return protocolText.replace(/"rate": null,/, `"rate": ${rate},`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const protocol = readProtocol();
  const ms = protocol.maxSearch;
  const details = [];
  const tryRate = async (rate) => {
    const runId = `max-${ms.arm}-${rate}`;
    const { metadata, summary } = await runOne({
      arm: ms.arm,
      runId,
      kind: 'max-search',
      rate,
      warmupSeconds: ms.warmupSeconds,
      durationSeconds: ms.durationSeconds,
      outDir: path.join(TMP, 'max-search', runId),
    });
    const counts = runCounts(summary, metadata);
    details.push({ rate, imageId: metadata.image.id, startedAt: metadata.startedAt, ...counts, passed: stepPassed(counts) });
    console.log(JSON.stringify({ rate, passed: stepPassed(counts), dropped: counts.droppedMeasured }));
    return stepPassed(counts);
  };
  const { maximum } = await search(tryRate, ms);
  const rate = measuredRate(maximum);
  writeFileSync(
    path.join(EVIDENCE, 'max-search.json'),
    `${JSON.stringify({ arm: ms.arm, rules: ms, maximum, rate, steps: details }, null, 2)}\n`,
  );
  if (maximum === null) {
    console.error(`arm ${ms.arm} cannot sustain the first step (${ms.startRate}/s): stop and ask the founder`);
    process.exitCode = 1;
  } else {
    writeFileSync(PROTOCOL_FILE, withRate(readFileSync(PROTOCOL_FILE, 'utf8'), rate));
    console.log(`maximum ${maximum}/s; measured rate ${rate}/s written to protocol.json`);
  }
}
