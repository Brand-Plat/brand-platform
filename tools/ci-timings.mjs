#!/usr/bin/env node
// How long CI makes a change wait, against a budget (factory/decisions/FD-015.md).
//   pnpm ci:timings [--hours 168] [--json]          print the report
//   node tools/ci-timings.mjs --hours 24 --issue    Nightly: also open, update or close the one `ci-health` issue
// Reads the successful first attempts of the CI workflow through `gh`, which needs a login or GH_TOKEN. It imports
// nothing but Node's built-ins, so Nightly runs it next to a token that can write issues without installing a package.
// Definitions:
//   wait       from the start of a run to the end of its last job: how long a push waits for its checks
//   queue      from a job's creation to its start; for a job that needs others, creation comes after they end
//   p50, p95   nearest rank, over the runs in the window
//   budget     BUDGET below, judged for each event that has at least MIN_RUNS runs in the window
import { execFile } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

/** Minutes a pull request or a merge queue entry may wait for CI. Raising one is a founder decision (FD-015). */
export const BUDGET = { p50: 5, p95: 7 };
export const MIN_RUNS = 5;
export const LABEL = 'ci-health';
const EVENTS = ['pull_request', 'merge_group'];
const AT_ONCE = 8;

export const percentile = (values, p) => [...values].sort((a, b) => a - b)[Math.max(0, Math.ceil(values.length * p) - 1)];
const seconds = (from, to) => (Date.parse(to) - Date.parse(from)) / 1000;
const spread = (values) => ({ p50: percentile(values, 0.5), p95: percentile(values, 0.95) });
const push = (map, key, value) => map.set(key, [...(map.get(key) ?? []), value]);

/** The report on runs of one event: { runs, wait, jobs, steps }, times in seconds, slowest first. */
export function summarise(runs) {
  const waits = [];
  const jobs = new Map();
  const queues = new Map();
  const steps = new Map();
  for (const { startedAt, jobs: all } of runs) {
    const ran = all.filter((j) => j.conclusion !== 'skipped' && j.completed_at);
    if (!ran.length) continue;
    waits.push(Math.max(...ran.map((j) => seconds(startedAt, j.completed_at))));
    for (const job of ran) {
      push(jobs, job.name, seconds(job.started_at, job.completed_at));
      push(queues, job.name, Math.max(0, seconds(job.created_at, job.started_at)));
      for (const step of job.steps ?? []) if (step.started_at && step.completed_at) push(steps, `${job.name} / ${step.name}`, seconds(step.started_at, step.completed_at));
    }
  }
  const slowest = (map) => [...map].map(([name, values]) => ({ name, ...spread(values) })).sort((a, b) => b.p50 - a.p50);
  return { runs: waits.length, wait: waits.length ? spread(waits) : null, jobs: slowest(jobs).map((j) => ({ ...j, queue: spread(queues.get(j.name)) })), steps: slowest(steps).slice(0, 8) };
}

/** What breaks the budget, and whether any event had enough runs to judge. */
export function judge(report) {
  const judged = Object.entries(report).filter(([, r]) => r.runs >= MIN_RUNS);
  const problems = judged.flatMap(([event, r]) =>
    ['p50', 'p95'].filter((p) => r.wait[p] > BUDGET[p] * 60).map((p) => `${event}: ${p} wait is ${minutes(r.wait[p])} over ${r.runs} runs; the budget is ${BUDGET[p]} min`));
  return { judged: judged.length > 0, problems };
}

const minutes = (s) => `${(s / 60).toFixed(1)} min`;

export function format(report, hours) {
  const lines = [`CI over the last ${hours} hours (budget: p50 ${BUDGET.p50} min, p95 ${BUDGET.p95} min)`];
  for (const [event, r] of Object.entries(report)) {
    if (!r.runs) {
      lines.push('', `${event}: no successful runs`);
      continue;
    }
    lines.push('', `${event}: ${r.runs} runs, wait p50 ${minutes(r.wait.p50)}, p95 ${minutes(r.wait.p95)}${r.runs < MIN_RUNS ? ' (too few runs to judge)' : ''}`);
    for (const j of r.jobs) lines.push(`  ${j.name}: p50 ${Math.round(j.p50)}s, p95 ${Math.round(j.p95)}s, queued p50 ${Math.round(j.queue.p50)}s`);
    lines.push('  slowest steps:');
    for (const s of r.steps) lines.push(`    ${Math.round(s.p50)}s (p95 ${Math.round(s.p95)}s)  ${s.name}`);
  }
  return lines.join('\n');
}

/**
 * What to do with the one open issue: 'open', 'update', 'close' or null. A window with too few runs to judge never
 * closes an issue, because it does not show that the wait went down.
 */
export function issueAction({ problems, judged, open }) {
  if (problems.length) return open ? 'update' : 'open';
  return open && judged ? 'close' : null;
}

const exec = promisify(execFile);
const ghApi = async (...args) => {
  const { stdout } = await exec('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  return stdout.trim() ? JSON.parse(stdout) : null;
};

async function collect(api, event, since) {
  const listed = await api(`repos/{owner}/{repo}/actions/workflows/ci.yml/runs?event=${event}&status=success&per_page=100&created=${encodeURIComponent(`>=${since}`)}`);
  const runs = listed.workflow_runs.filter((r) => r.run_attempt === 1);
  const out = [];
  const next = runs.values();
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (const run of next) {
      const { jobs } = await api(`repos/{owner}/{repo}/actions/runs/${run.id}/jobs?per_page=100`);
      out.push({ startedAt: run.run_started_at, jobs });
    }
  }));
  return out;
}

async function fileIssue(api, { problems, judged }, text, runUrl) {
  const [issue] = await api(`repos/{owner}/{repo}/issues?labels=${LABEL}&state=open&per_page=1`);
  const action = issueAction({ problems, judged, open: Boolean(issue) });
  const body = [...problems.map((p) => `- ${p}`), '', '```', text, '```', '', `Run: ${runUrl}`].join('\n');
  if (action === 'open') await api('repos/{owner}/{repo}/issues', '-f', 'title=CI needs attention: Nightly failed or CI is over its time budget', '-f', `body=${body}`, '-f', `labels[]=${LABEL}`);
  if (action === 'update') await api(`repos/{owner}/{repo}/issues/${issue.number}/comments`, '-f', `body=${body}`);
  if (action === 'close') {
    await api(`repos/{owner}/{repo}/issues/${issue.number}/comments`, '-f', `body=Nightly passed and CI is inside its budget again. Run: ${runUrl}`);
    await api(`repos/{owner}/{repo}/issues/${issue.number}`, '-X', 'PATCH', '-f', 'state=closed');
  }
  return action;
}

export async function main(argv, { env = process.env, api = ghApi, now = Date.now(), log = console.log } = {}) {
  const at = argv.indexOf('--hours');
  const hours = at > -1 ? Number(argv[at + 1]) : 168;
  if (!Number.isFinite(hours) || hours <= 0) {
    log('--hours must be a positive number');
    return 2;
  }
  const since = `${new Date(now - hours * 3_600_000).toISOString().slice(0, 19)}Z`;
  const report = {};
  for (const event of EVENTS) report[event] = summarise(await collect(api, event, since));
  const { judged, problems } = judge(report);
  // Nightly passes the result of its tests, so a red night reaches the issue too: four in a row went unseen (FD-014)
  if (env.NIGHTLY_TESTS && env.NIGHTLY_TESTS !== 'success') problems.unshift(`Nightly's tests ended with ${env.NIGHTLY_TESTS}`);
  if (argv.includes('--json')) log(JSON.stringify({ hours, budget: BUDGET, report, problems }, null, 2));
  else log([format(report, hours), ...problems.map((p) => `OVER: ${p}`)].join('\n'));
  if (argv.includes('--issue')) {
    const url = `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`;
    log(`${LABEL} issue: ${(await fileIssue(api, { judged, problems }, format(report, hours), url)) ?? 'nothing to do'}`);
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
