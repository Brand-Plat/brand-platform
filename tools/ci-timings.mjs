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
const CAUSES = ['nightly', 'timings', ...EVENTS];
const TRIES = 3;
const PAGE = 100;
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

/**
 * Each cause of trouble with what is wrong now, and the causes this window shows to be well. An event with fewer than
 * MIN_RUNS runs is neither: too few runs say nothing about its wait.
 */
export function judge(report) {
  const failing = {};
  const well = [];
  for (const [event, r] of Object.entries(report)) {
    if (r.runs < MIN_RUNS) continue;
    const over = ['p50', 'p95'].filter((p) => r.wait[p] > BUDGET[p] * 60).map((p) => `${event}: ${p} wait is ${minutes(r.wait[p])} over ${r.runs} runs; the budget is ${BUDGET[p]} min`);
    if (over.length) failing[event] = over;
    else well.push(event);
  }
  return { failing, well };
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

const MARK = /<!-- ci-health: ([\w ]*)-->/;
/** The causes an issue still waits on, from the mark in its body; every cause when the mark is gone. */
export const openCauses = (body) => (MARK.exec(body ?? '')?.[1].trim().split(/\s+/).filter(Boolean)) ?? CAUSES;

/**
 * What to do with the one open issue ('open', 'update', 'close' or null) and the causes it then waits on. A cause goes
 * only once a window shows it is well, so a slow merge queue stays on the issue through days with few merges.
 */
export function issueAction({ failing, well }, waiting) {
  const causes = [...new Set([...(waiting ?? []), ...Object.keys(failing)])].filter((c) => failing[c] || !well.includes(c));
  if (!waiting) return { action: causes.length ? 'open' : null, causes };
  return { action: causes.length ? 'update' : 'close', causes };
}

const exec = promisify(execFile);
const ghApi = async (...args) => {
  const { stdout } = await exec('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  return stdout.trim() ? JSON.parse(stdout) : null;
};

/** `api` tried again on a failure, for reads only: a repeated write could post twice (FD-015). */
const reading = (api, sleep) => async (url) => {
  for (let left = TRIES - 1; ; left--) {
    try {
      return await api(url);
    } catch (error) {
      if (!left) throw error;
      await sleep(2000);
    }
  }
};

async function collect(read, event, since) {
  const runs = [];
  for (let page = 1; ; page++) {
    const listed = await read(`repos/{owner}/{repo}/actions/workflows/ci.yml/runs?event=${event}&status=success&per_page=${PAGE}&page=${page}&created=${encodeURIComponent(`>=${since}`)}`);
    // a fork names its own jobs and steps, and those names would reach a public issue (FD-015)
    runs.push(...listed.workflow_runs.filter((r) => r.run_attempt === 1 && r.head_repository?.full_name === r.repository.full_name));
    if (listed.workflow_runs.length < PAGE) break;
  }
  const out = [];
  const next = runs.values();
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (const run of next) {
      const { jobs } = await read(`repos/{owner}/{repo}/actions/runs/${run.id}/jobs?per_page=${PAGE}`);
      out.push({ startedAt: run.run_started_at, jobs });
    }
  }));
  return out;
}

async function fileIssue(api, read, verdict, text, runUrl) {
  const [issue] = await read(`repos/{owner}/{repo}/issues?labels=${LABEL}&state=open&per_page=1`);
  const { action, causes } = issueAction(verdict, issue && openCauses(issue.body));
  const problems = Object.values(verdict.failing).flat();
  const said = [...problems.map((p) => `- ${p}`), '', '```', text, '```', '', `Run: ${runUrl}`].join('\n');
  const marked = (body) => `${body.replace(MARK, '').trimEnd()}\n\n<!-- ci-health: ${causes.join(' ')} -->`;
  if (action === 'open') {
    // the label first, as tools/factory/conflicts.mjs does: an issue without it would be opened again every night (FD-015)
    await api('repos/{owner}/{repo}/labels', '-f', `name=${LABEL}`, '-f', 'color=b60205', '-f', 'description=Nightly failed or CI is over its time budget (FD-015)').catch((error) => {
      if (!/already_exists/.test(`${error.message}${error.stdout ?? ''}`)) throw error;
    });
    await api('repos/{owner}/{repo}/issues', '-f', 'title=CI needs attention: Nightly failed or CI is over its time budget', '-f', `body=${marked(said)}`, '-f', `labels[]=${LABEL}`);
    return action;
  }
  if (!action) return action;
  const url = `repos/{owner}/{repo}/issues/${issue.number}`;
  if (action === 'close') {
    await api(`${url}/comments`, '-f', `body=Well again: ${openCauses(issue.body).join(', ')}. Run: ${runUrl}`);
    await api(url, '-X', 'PATCH', '-f', 'state=closed');
    return action;
  }
  if (problems.length) await api(`${url}/comments`, '-f', `body=${said}`);
  await api(url, '-X', 'PATCH', '-f', `body=${marked(issue.body ?? '')}`);
  return action;
}

export async function main(argv, { env = process.env, api = ghApi, now = Date.now(), log = console.log, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const at = argv.indexOf('--hours');
  const hours = at > -1 ? Number(argv[at + 1]) : 168;
  if (!Number.isFinite(hours) || hours <= 0) {
    log('--hours must be a positive number');
    return 2;
  }
  const since = `${new Date(now - hours * 3_600_000).toISOString().slice(0, 19)}Z`;
  const read = reading(api, sleep);
  const report = {};
  let unread;
  try {
    for (const event of EVENTS) report[event] = summarise(await collect(read, event, since));
  } catch (error) {
    // a failed `gh` call names the command on the first line and the reason on the last (FD-015)
    unread = error.message.trim().split('\n').at(-1);
  }
  const verdict = judge(report);
  // Nightly passes the result of its tests, so a red night reaches the issue too, even when the timings cannot be read:
  // four red nights in a row went unseen (FD-014)
  if (env.NIGHTLY_TESTS === 'success') verdict.well.push('nightly');
  else if (env.NIGHTLY_TESTS) verdict.failing.nightly = [`Nightly's tests ended with ${env.NIGHTLY_TESTS}`];
  if (unread) verdict.failing.timings = [`CI's timings could not be read: ${unread}`];
  else verdict.well.push('timings');
  const problems = Object.values(verdict.failing).flat();
  if (argv.includes('--json')) log(JSON.stringify({ hours, budget: BUDGET, report, problems }, null, 2));
  else log([format(report, hours), ...problems.map((p) => `PROBLEM: ${p}`)].join('\n'));
  if (argv.includes('--issue')) {
    const url = `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`;
    log(`${LABEL} issue: ${(await fileIssue(api, read, verdict, format(report, hours), url)) ?? 'nothing to do'}`);
  }
  return unread ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
