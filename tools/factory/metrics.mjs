#!/usr/bin/env node
// What the factory's runs cost and how often they go back, read from the run records (T0-141).
//   pnpm factory:metrics [--json] [--days N]
// Reads .factory/runs/<task>/run.json and .factory/runs/.archive/*/run.json, with scores.json beside each, and the
// first-parent history of main. Prints one row per run, the totals, and the revert rate of main over the window.
// Definitions:
//   cost         USD of every agent launch in the run (each launch once) plus its graders in scores.json
//   agent steps  agent launches that reported usage; a resumed run records a launch again with the same usage,
//                which counts once. A launch that reported none (a Codex run that crashed) is not counted
//   returns      launches and checks whose outcome is revise or fail
//   founder      stops that waited for the founder (founder_plan, founder_answer, founder_merge)
//   machine      stops that waited for a machine problem
//   revert rate  commits on main in the window whose subject starts with revert or whose body says
//                "This reverts commit", over all commits on main in the window
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const usd = (n) => `$${n.toFixed(2)}`;

/** The metrics of one run record (run.json) and its graders (scores.json, a list, or undefined). */
export function runMetrics(record, scores = []) {
  const seen = new Set();
  let cost = 0;
  let agentSteps = 0;
  let returns = 0;
  let founderStops = 0;
  let machineStops = 0;
  for (const step of record.steps ?? []) {
    if (step.usage) {
      const key = `${step.stage}|${JSON.stringify(step.usage)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      agentSteps += 1;
      cost += Number(step.usage.costUsd ?? 0);
    }
    if (step.step === 'final') {
      if (step.outcome === 'waiting' && /founder/.test(step.reason ?? '')) founderStops += 1;
      else if (step.outcome === 'waiting' && /machine problem/.test(step.reason ?? '')) machineStops += 1;
    } else if (step.outcome === 'revise' || step.outcome === 'fail') {
      returns += 1;
    }
  }
  const graderCost = (Array.isArray(scores) ? scores : []).reduce((sum, s) => sum + Number(s?.usage?.costUsd ?? 0), 0);
  const last = (record.steps ?? []).at(-1);
  return {
    task: record.task,
    runId: record.runId,
    costUsd: cost + graderCost,
    agentSteps,
    returns,
    founderStops,
    machineStops,
    last: last ? `${last.stage} ${last.outcome}${last.reason ? `: ${last.reason}` : ''}` : 'no steps',
  };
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
  const totals = rows.reduce(
    (t, r) => ({ runs: t.runs + 1, costUsd: t.costUsd + r.costUsd, agentSteps: t.agentSteps + r.agentSteps, returns: t.returns + r.returns, founderStops: t.founderStops + r.founderStops, machineStops: t.machineStops + r.machineStops }),
    { runs: 0, costUsd: 0, agentSteps: 0, returns: 0, founderStops: 0, machineStops: 0 },
  );
  let reverts;
  try {
    reverts = { ref, days, ...revertRate(mainCommits(root, ref, days)) };
  } catch (e) {
    problems.push(`git log ${ref}: ${e.message.split('\n')[0]}`);
  }
  return { runs: rows, totals, reverts, problems };
}

/** The report as text. */
export function formatReport(report) {
  const lines = ['task     run       cost    steps  returns  founder  machine  last'];
  for (const r of report.runs) {
    lines.push(`${r.task.padEnd(8)} ${String(r.runId).slice(0, 8).padEnd(9)} ${usd(r.costUsd).padStart(7)} ${String(r.agentSteps).padStart(6)} ${String(r.returns).padStart(8)} ${String(r.founderStops).padStart(8)} ${String(r.machineStops).padStart(8)}  ${r.last.slice(0, 70)}`);
  }
  const t = report.totals;
  lines.push(`total    ${String(t.runs).padEnd(9)} ${usd(t.costUsd).padStart(7)} ${String(t.agentSteps).padStart(6)} ${String(t.returns).padStart(8)} ${String(t.founderStops).padStart(8)} ${String(t.machineStops).padStart(8)}`);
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
