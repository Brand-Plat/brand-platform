#!/usr/bin/env node
// What the factory's runs cost and how often they go back, read from the run records (T0-141).
//   pnpm factory:metrics [--json] [--days N]
// Reads .factory/runs/<task>/run.json and .factory/runs/.archive/*/run.json, with scores.json beside each, and the
// first-parent history of main. Prints one row per run, the totals, and the revert rate of main over the window.
// Definitions:
//   cost         USD of every agent launch in the run (each launch once) plus its graders in scores.json; a launch
//                that resumed a session costs what the session's total rose by (ownCosts)
//   agent steps  agent launches that reported usage; a resumed run records a launch again with the same usage,
//                which counts once. A launch that reported none (a Codex run that crashed) is not counted
//   returns      launches and checks whose outcome is revise or fail, but not what the founder sent back (FD-018)
//   founder      stops that waited for the founder (founder_plan, founder_answer, founder_merge)
//   machine      stops that waited for a machine problem
//   revert rate  commits on main in the window whose subject starts with revert or whose body says
//                "This reverts commit", over all commits on main in the window
//   plan checks  each plan the founder decided on after its review (FD-024): what the review said and what the founder
//                answered. One with open questions is apart: an answer to them is no fault the review missed
//   merged       the run reached `end`, which only a merged run does (T0-153)
//   tokens       input, output, cache-read and cache-write tokens of each launch once, as cost, graders included
//   agent time   durationMs of each launch once, graders included; the median is over runs
//   cost per merged pull request  the cost of every run over the runs that merged: what a merged change costs
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ownCosts, pendingLaunch } from './runtime/harness.mjs';

const usd = (n) => `$${n.toFixed(2)}`;
const TOKENS = ['input', 'output', 'cacheRead', 'cacheWrite'];
const noTokens = () => Object.fromEntries(TOKENS.map((k) => [k, 0]));
const addTokens = (sum, tokens) => {
  for (const k of TOKENS) sum[k] += Number(tokens?.[k] ?? 0);
  return sum;
};
const minutes = (ms) => `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
const median = (values) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/** The metrics of one run record (run.json) and its graders (scores.json, a list, or undefined). */
export function runMetrics(record, scores = []) {
  const seen = new Set();
  let cost = 0;
  let agentSteps = 0;
  let returns = 0;
  let founderStops = 0;
  let machineStops = 0;
  let merged = false;
  let spike = false;
  let agentMs = 0;
  const tokens = noTokens();
  const launches = [];
  const waiting = pendingLaunch(record);
  for (const step of [...(record.steps ?? []), ...(waiting ? [waiting] : [])]) {
    if (step.stage === 'end') merged = true;
    // a spike reaches the end without a merge (T0-162)
    if (step.stage === 'merge' && step.spike) spike = true;
    if (step.usage) {
      const key = `${step.stage}|${JSON.stringify(step.usage)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      agentSteps += 1;
      launches.push(step);
      agentMs += Number(step.usage.durationMs ?? 0);
      addTokens(tokens, step.usage.tokens);
    }
    if (step.step === 'final') {
      if (step.outcome === 'waiting' && /founder/.test(step.reason ?? '')) founderStops += 1;
      else if (step.outcome === 'waiting' && /machine problem/.test(step.reason ?? '')) machineStops += 1;
    } else if ((step.outcome === 'revise' || step.outcome === 'fail') && !step.byFounder) {
      returns += 1;
    }
  }
  const graders = Array.isArray(scores) ? scores : [];
  cost = ownCosts(launches).reduce((sum, c) => sum + c, 0);
  const graderCost = ownCosts(graders).reduce((sum, c) => sum + c, 0);
  for (const g of graders) {
    agentMs += Number(g?.usage?.durationMs ?? 0);
    addTokens(tokens, g?.usage?.tokens);
  }
  const last = (record.steps ?? []).at(-1);
  return {
    task: record.task,
    runId: record.runId,
    costUsd: cost + graderCost,
    agentSteps,
    returns,
    founderStops,
    machineStops,
    merged: merged && !spike,
    tokens,
    agentMs,
    last: last ? `${last.stage} ${last.outcome}${last.reason ? `: ${last.reason}` : ''}` : 'no steps',
  };
}

const PLAN_CHECKS = ['passedApproved', 'passedSentBack', 'gapsApproved', 'gapsSentBack', 'questions', 'unchecked'];

/** How often the plan review agreed with the founder, over the plans the founder decided on (FD-024). */
export function planChecks(records) {
  const score = Object.fromEntries(PLAN_CHECKS.map((k) => [k, 0]));
  for (const { steps = [] } of records) {
    let waited;
    for (const step of steps) {
      if (step.step === 'final') {
        // a stop or a machine problem after the founder was asked does not end the question (FD-024)
        if (step.stage === 'plan-review' && /at founder_plan/.test(step.reason ?? '')) waited = step;
        continue;
      }
      if (waited && step.stage === 'plan-review') {
        const sentBack = step.byFounder === true;
        if (/(: |; )answer its \d+ open question\(s\)/.test(waited.reason)) score.questions += 1;
        else if (!['PASS', 'FAIL'].includes(step.verdict)) score.unchecked += 1;
        else score[`${step.verdict === 'PASS' ? 'passed' : 'gaps'}${sentBack ? 'SentBack' : 'Approved'}`] += 1;
      }
      waited = undefined;
    }
  }
  return score;
}

/** Revert rate over commits given as { subject, body }. */
export function revertRate(commits) {
  const reverts = commits.filter((c) => /^revert/i.test(c.subject) || /This reverts commit/.test(c.body ?? '')).length;
  return { commits: commits.length, reverts, rate: commits.length ? reverts / commits.length : 0 };
}

/** The run records under a .factory/runs directory: [{ dir, record, scores }] and the paths that could not be read. */
export function readRuns(runsDir) {
  const dirs = [];
  if (existsSync(runsDir)) {
    for (const name of readdirSync(runsDir)) {
      if (name === '.archive') {
        for (const old of readdirSync(path.join(runsDir, name))) dirs.push(path.join(runsDir, name, old));
      } else if (!name.startsWith('.')) dirs.push(path.join(runsDir, name));
    }
  }
  const runs = [];
  const problems = [];
  for (const dir of dirs) {
    const file = path.join(dir, 'run.json');
    if (!existsSync(file)) continue;
    try {
      const record = JSON.parse(readFileSync(file, 'utf8'));
      const scoresFile = path.join(dir, 'scores.json');
      const scores = existsSync(scoresFile) ? JSON.parse(readFileSync(scoresFile, 'utf8')) : [];
      runs.push({ dir, record, scores });
    } catch (e) {
      problems.push(`${file}: ${e.message}`);
    }
  }
  return { runs, problems };
}

/** Commits on the first-parent history of ref in the last `days` days, read with git in root. */
export function mainCommits(root, ref, days) {
  const out = execFileSync('git', ['log', '--first-parent', `--since=${days} days ago`, '--format=%s%x1f%b%x1e', ref], { cwd: root, encoding: 'utf8' });
  return out
    .split('\x1e')
    .map((c) => c.replace(/^\n/, ''))
    .filter((c) => c.trim())
    .map((c) => {
      const [subject, body] = c.split('\x1f');
      return { subject: subject.trim(), body: body ?? '' };
    });
}

/** The whole report as data. */
export function buildReport({ root, ref = 'main', days = 30 }) {
  const { runs, problems } = readRuns(path.join(root, '.factory', 'runs'));
  const rows = runs.map(({ record, scores }) => runMetrics(record, scores)).sort((a, b) => `${a.task}${a.runId}`.localeCompare(`${b.task}${b.runId}`));
  const sums = rows.reduce(
    (t, r) => ({ runs: t.runs + 1, costUsd: t.costUsd + r.costUsd, agentSteps: t.agentSteps + r.agentSteps, returns: t.returns + r.returns, founderStops: t.founderStops + r.founderStops, machineStops: t.machineStops + r.machineStops, merged: t.merged + (r.merged ? 1 : 0) }),
    { runs: 0, costUsd: 0, agentSteps: 0, returns: 0, founderStops: 0, machineStops: 0, merged: 0 },
  );
  // every run's cost counts toward what the merged changes cost, the runs that never merged included (T0-153)
  const totals = { ...sums, costPerMergedUsd: sums.merged ? sums.costUsd / sums.merged : null, tokens: rows.reduce((t, r) => addTokens(t, r.tokens), noTokens()), medianAgentMs: median(rows.map((r) => r.agentMs)) };
  let reverts;
  try {
    reverts = { ref, days, ...revertRate(mainCommits(root, ref, days)) };
  } catch (e) {
    problems.push(`git log ${ref}: ${e.message.split('\n')[0]}`);
  }
  return { runs: rows, totals, planChecks: planChecks(runs.map((r) => r.record)), reverts, problems };
}

/** The report as text. */
export function formatReport(report) {
  const lines = ['task     run       cost    steps  returns  founder  machine  merged  agent time  last'];
  for (const r of report.runs) {
    lines.push(`${r.task.padEnd(8)} ${String(r.runId).slice(0, 8).padEnd(9)} ${usd(r.costUsd).padStart(7)} ${String(r.agentSteps).padStart(6)} ${String(r.returns).padStart(8)} ${String(r.founderStops).padStart(8)} ${String(r.machineStops).padStart(8)}  ${(r.merged ? 'yes' : 'no').padEnd(6)}  ${minutes(r.agentMs).padEnd(10)}  ${r.last.slice(0, 70)}`);
  }
  const t = report.totals;
  lines.push(`total    ${String(t.runs).padEnd(9)} ${usd(t.costUsd).padStart(7)} ${String(t.agentSteps).padStart(6)} ${String(t.returns).padStart(8)} ${String(t.founderStops).padStart(8)} ${String(t.machineStops).padStart(8)}`);
  lines.push(`merged ${t.merged} of ${t.runs} runs; cost per merged pull request: ${t.costPerMergedUsd == null ? 'none merged yet' : usd(t.costPerMergedUsd)}`);
  lines.push(`median agent time per run: ${minutes(t.medianAgentMs)}; tokens: ${t.tokens.input} in, ${t.tokens.output} out, ${t.tokens.cacheRead} cache read, ${t.tokens.cacheWrite} cache write`);
  const c = report.planChecks;
  const decided = PLAN_CHECKS.reduce((n, k) => n + c[k], 0);
  if (decided) lines.push(`plan checks: ${decided} plans you decided on; passed by the review: you approved ${c.passedApproved} and sent back ${c.passedSentBack}; with gaps: you approved ${c.gapsApproved} and sent back ${c.gapsSentBack}; with open questions: ${c.questions}; not reviewed: ${c.unchecked}`);
  if (report.reverts) {
    const v = report.reverts;
    lines.push('', `revert rate on ${v.ref}, last ${v.days} days: ${v.reverts} of ${v.commits} commits (${(v.rate * 100).toFixed(1)}%)`);
  }
  for (const p of report.problems) lines.push(`could not read ${p}`);
  return lines.join('\n');
}

function main(argv) {
  const json = argv.includes('--json');
  const daysAt = argv.indexOf('--days');
  const days = daysAt === -1 ? 30 : Number(argv[daysAt + 1]);
  if (!Number.isInteger(days) || days <= 0) {
    console.error('factory:metrics: --days takes a whole number of days greater than 0, for example --days 30');
    return 2;
  }
  const rootAt = argv.indexOf('--root');
  const root = rootAt === -1 ? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..') : path.resolve(argv[rootAt + 1]);
  const refAt = argv.indexOf('--ref');
  const report = buildReport({ root, days, ref: refAt === -1 ? 'main' : argv[refAt + 1] });
  console.log(json ? JSON.stringify(report, null, 2) : formatReport(report));
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
