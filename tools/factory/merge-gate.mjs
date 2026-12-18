#!/usr/bin/env node
// The decision step of the factory's merge (.github/workflows/factory-merge.yml, factory/DECISIONS.md). With the workflow's own
// read-only token, never the founder's, it decides whether one reviewed commit may land. It imports nothing but
// Node's built-ins and ./runtime/codeowners.mjs, which imports nothing: no package code runs in that job.
//   - the pull request is open against main and up to date with it, and its head is the requested SHA;
//   - every check run on that SHA has finished green, and the `gates` check succeeded;
//   - the pull request author's verdict comment records, for that SHA, audit-tests PASS, review APPROVE or SHALLOW, and
//     e2e PASS or NO-APP; SHALLOW, no review, holds only for a change with fewer than DEEP_FILES files outside docs/
//     (a money, sign-in, privacy or migration path is code-owned, so it never reaches this step without the founder);
//   - no changed file needs the founder (CODEOWNERS on main, with the status-only backlog exception).
// When every rule holds it exits 0, and the next step (tools/factory/land.mjs) merges; otherwise the job stops.
// It fails closed: anything it cannot read refuses the merge.
//   node tools/factory/merge-gate.mjs --pr <number> --sha <full SHA>
// Environment: GITHUB_TOKEN and GITHUB_REPOSITORY (owner/name).
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { founderFiles, ownedPatterns } from './runtime/codeowners.mjs';

const GREEN = new Set(['success', 'skipped', 'neutral']);
const REQUIRED_CHECK = 'gates';
// GitHub lists at most this many files of a pull request
const FILE_LIMIT = 3000;
// a change with this many files outside docs/ is deep and must have been reviewed: harness.mjs DEEP_FILES, copied
// because this job imports no runtime module; tests/factory/runtime.test.mjs holds the two equal
export const DEEP_FILES = 5;

/** The lines the runtime posts in its verdict comment, one per judgement stage. */
export function verdictLines(sha) {
  return {
    'audit-tests': new RegExp(`^audit-tests: VERDICT: PASS ${sha}$`, 'm'),
    review: new RegExp(`^review: VERDICT: (APPROVE|SHALLOW) ${sha}$`, 'm'),
    e2e: new RegExp(`^e2e: VERDICT: (PASS|NO-APP) ${sha}$`, 'm'),
  };
}

/**
 * Whether the commit may land. Pure: every input is what GitHub returned.
 * `kind` says who can fix a refusal: `commit` (back to implement), `behind` (the runtime updates the branch),
 * `founder` (the founder decides) or `setup` (the founder fixes the repository's configuration).
 * @returns {{ok: boolean, kind?: string, reasons: string[]}}
 */
export function decide({ sha, pr, behindBy, files, codeowners, tasksBase, tasksHead, taskId, checkRuns, comments }) {
  if (!/^[0-9a-f]{40}$/.test(sha)) return { ok: false, kind: 'setup', reasons: [`'${sha}' is not a full commit SHA`] };
  if (!ownedPatterns(codeowners ?? '').length) return { ok: false, kind: 'setup', reasons: ['CODEOWNERS on main could not be read or owns nothing'] };
  const reasons = { commit: [], behind: [], founder: [], setup: [] };
  if (pr.state !== 'open') reasons.setup.push(`the pull request is ${pr.state}`);
  if (pr.draft) reasons.setup.push('the pull request is a draft');
  if (pr.base?.ref !== 'main') reasons.setup.push(`the pull request targets ${pr.base?.ref}, not main`);
  if (pr.head?.sha !== sha) reasons.commit.push(`the head is ${pr.head?.sha}, not the reviewed ${sha}`);
  if (!Number.isInteger(behindBy)) reasons.setup.push('the branch could not be compared with main');
  else if (behindBy > 0) reasons.behind.push(`the branch is ${behindBy} commit(s) behind main`);
  if (!taskId) reasons.commit.push('the pull request body has no Task: line');
  if (files.count !== pr.changed_files || pr.changed_files >= FILE_LIMIT) reasons.setup.push(`GitHub listed ${files.count} of ${pr.changed_files} changed files`);

  const runs = latestRuns(checkRuns.filter((r) => r.name !== 'factory-merge'));
  const gates = runs.filter((r) => r.name === REQUIRED_CHECK);
  if (!gates.length || !gates.every((r) => r.status === 'completed' && r.conclusion === 'success')) reasons.commit.push(`the required check '${REQUIRED_CHECK}' has not succeeded on ${sha}`);
  for (const r of runs) {
    if (r.status !== 'completed') reasons.commit.push(`check '${r.name}' is ${r.status}`);
    else if (!GREEN.has(r.conclusion)) reasons.commit.push(`check '${r.name}' concluded ${r.conclusion}`);
  }

  const author = pr.user?.login;
  const own = comments.filter((c) => c.user?.login === author);
  for (const [stage, line] of Object.entries(verdictLines(sha))) {
    if (!own.some((c) => line.test(c.body ?? ''))) reasons.commit.push(`no ${stage} verdict for ${sha} from ${author}`);
  }
  // no review is enough only for a change that is not deep (factory/DECISIONS.md item 8)
  const shallow = own.some((c) => new RegExp(`^review: VERDICT: SHALLOW ${sha}$`, 'm').test(c.body ?? ''));
  const outsideDocs = files.names.filter((f) => !f.startsWith('docs/')).length;
  if (shallow && outsideDocs >= DEEP_FILES) reasons.commit.push(`the review verdict is SHALLOW, but ${outsideDocs} changed files are outside docs/, so the change is deep and needs a review`);

  const needFounder = founderFiles({ changed: files.names, codeowners, taskId, tasksBase, tasksHead });
  if (needFounder.length) reasons.founder.push(`the founder approves changes to ${needFounder.slice(0, 5).join(', ')}${needFounder.length > 5 ? ` and ${needFounder.length - 5} more` : ''}`);
  // the first kind with a reason decides who acts; every reason is reported
  const kind = ['setup', 'founder', 'commit', 'behind'].find((k) => reasons[k].length);
  const all = Object.values(reasons).flat();
  return kind ? { ok: false, kind, reasons: all } : { ok: true, reasons: [] };
}

/**
 * The newest check run of each name. A run cancelled by a later one on the same commit still runs `gates` (it has
 * `if: always()`), which concludes `failure` and stays on the commit beside the later run's.
 */
export function latestRuns(runs) {
  const byName = new Map();
  for (const r of runs) if (!byName.has(r.name) || (r.id ?? 0) > (byName.get(r.name).id ?? 0)) byName.set(r.name, r);
  return [...byName.values()];
}

export const taskOf = (body) => /^Task: (T[0-9A-Z]+-\d{3})\s*$/m.exec(body ?? '')?.[1];

async function api(token, url) {
  const res = await fetch(`https://api.github.com${url}`, {
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'factory-merge' },
  });
  const text = await res.text();
  if (!res.ok) throw Object.assign(new Error(`GET ${url}: ${res.status} ${text.slice(0, 300)}`), { status: res.status });
  return JSON.parse(text);
}

async function all(token, url, key) {
  const out = [];
  for (let page = 1; ; page++) {
    const data = await api(token, `${url}${url.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    const items = key ? data[key] : data;
    out.push(...items);
    if (items.length < 100) return out;
  }
}

/** A file at a ref, or undefined when it does not exist there (404). Any other failure throws. */
async function fileAt(token, repo, file, ref) {
  try {
    const data = await api(token, `/repos/${repo}/contents/${file}?ref=${ref}`);
    return Buffer.from(data.content, 'base64').toString('utf8');
  } catch (e) {
    if (e.status === 404) return undefined;
    throw e;
  }
}

/** Everything decide() reads, fetched from GitHub. */
export async function gather(token, repo, prNumber, sha) {
  const pr = await api(token, `/repos/${repo}/pulls/${prNumber}`);
  const listed = await all(token, `/repos/${repo}/pulls/${prNumber}/files`);
  const files = { count: listed.length, names: listed.flatMap((f) => [f.filename, f.previous_filename].filter(Boolean)) };
  // the rules come from main, never from the change under review
  const codeowners = await fileAt(token, repo, '.github/CODEOWNERS', pr.base.sha);
  const tasks = 'docs/product/tasks.yaml';
  const [tasksBase, tasksHead] = files.names.includes(tasks) ? [await fileAt(token, repo, tasks, pr.base.sha), await fileAt(token, repo, tasks, sha)] : [];
  const checkRuns = await all(token, `/repos/${repo}/commits/${sha}/check-runs`, 'check_runs');
  const comments = await all(token, `/repos/${repo}/issues/${prNumber}/comments`);
  // mergeable_state reports `blocked` before the approval exists, whether or not the branch is behind
  const { behind_by: behindBy } = await api(token, `/repos/${repo}/compare/${pr.base.ref}...${sha}`);
  return { sha, pr, behindBy, files, codeowners, tasksBase, tasksHead, taskId: taskOf(pr.body), checkRuns, comments };
}

function report(result, detail) {
  // the local runtime reads this line from the run log (tools/factory/runtime/stages.mjs)
  const line = `FACTORY-MERGE-RESULT: ${result} ${detail}`;
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
}

async function main(argv) {
  const arg = (name) => argv[argv.indexOf(name) + 1];
  const prNumber = Number(arg('--pr'));
  const sha = String(arg('--sha') ?? '');
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY ?? '';
  if (!Number.isInteger(prNumber) || prNumber <= 0 || !token || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return report('setup', '--pr, GITHUB_TOKEN or GITHUB_REPOSITORY is missing'), 1;
  const result = decide(await gather(token, repo, prNumber, sha));
  if (!result.ok) return report(result.kind, result.reasons.join('; ')), 2;
  report('ok', `${sha} of #${prNumber} may land`);
  return 0;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      report('setup', e.message);
      process.exit(1);
    },
  );
}
