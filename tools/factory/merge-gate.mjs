#!/usr/bin/env node
// The factory's merge stage, run in GitHub by .github/workflows/factory-merge.yml (ADR-0047). It lands exactly one
// reviewed commit, and only when the rules in ADR-0046 item 6 hold for it:
//   - the pull request is open against main, was opened by the account that posted the verdicts, and its head is
//     the requested SHA;
//   - every check run on that SHA has finished green, the `gates` check among them;
//   - the factory's verdict comment records audit-tests PASS, review APPROVE and e2e PASS or NO-APP for that SHA;
//   - no changed file needs the founder (CODEOWNERS on main, with the status-only backlog exception).
// It then approves with the founder's token and squash-merges with the SHA pinned, so a newer push cannot land.
//   node tools/factory/merge-gate.mjs --pr <number> --sha <full SHA> [--dry-run]
// Environment: FOUNDER_TOKEN (the factory-merge environment's secret), GITHUB_REPOSITORY (owner/name).
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { founderFiles } from './runtime/codeowners.mjs';

const GREEN = new Set(['success', 'skipped', 'neutral']);
const REQUIRED_CHECK = 'gates';

/** The lines the runtime posts in its verdict comment, one per judgement stage. */
export function verdictLines(sha) {
  return {
    'audit-tests': new RegExp(`^audit-tests: VERDICT: PASS ${sha}$`, 'm'),
    review: new RegExp(`^review: VERDICT: APPROVE ${sha}$`, 'm'),
    e2e: new RegExp(`^e2e: VERDICT: (PASS|NO-APP) ${sha}$`, 'm'),
  };
}

/**
 * Whether the commit may land. Pure: every input is what GitHub returned.
 * @returns {{ok: boolean, reasons: string[]}}
 */
export function decide({ sha, pr, files, codeowners, tasksBase, tasksHead, taskId, checkRuns, comments }) {
  const reasons = [];
  if (!/^[0-9a-f]{40}$/.test(sha)) return { ok: false, reasons: [`'${sha}' is not a full commit SHA`] };
  if (pr.state !== 'open') reasons.push(`the pull request is ${pr.state}`);
  if (pr.draft) reasons.push('the pull request is a draft');
  if (pr.base?.ref !== 'main') reasons.push(`the pull request targets ${pr.base?.ref}, not main`);
  if (pr.head?.sha !== sha) reasons.push(`the head is ${pr.head?.sha}, not the reviewed ${sha}`);
  if (!taskId) reasons.push('the pull request body has no Task: line');

  const runs = checkRuns.filter((r) => r.name !== 'factory-merge');
  if (!runs.some((r) => r.name === REQUIRED_CHECK)) reasons.push(`the required check '${REQUIRED_CHECK}' has not run on ${sha}`);
  for (const r of runs) {
    if (r.status !== 'completed') reasons.push(`check '${r.name}' is ${r.status}`);
    else if (!GREEN.has(r.conclusion)) reasons.push(`check '${r.name}' concluded ${r.conclusion}`);
  }

  const author = pr.user?.login;
  const own = comments.filter((c) => c.user?.login === author);
  for (const [stage, line] of Object.entries(verdictLines(sha))) {
    if (!own.some((c) => line.test(c.body ?? ''))) reasons.push(`no ${stage} verdict for ${sha} from ${author}`);
  }

  const needFounder = founderFiles({ changed: files, codeowners, taskId, tasksBase, tasksHead });
  if (needFounder.length) reasons.push(`the founder approves changes to ${needFounder.slice(0, 5).join(', ')}${needFounder.length > 5 ? ` and ${needFounder.length - 5} more` : ''}`);
  return { ok: reasons.length === 0, reasons };
}

export const taskOf = (body) => /^Task: (T[0-9A-Z]+-\d{3})\s*$/m.exec(body ?? '')?.[1];

async function api(token, method, url, body) {
  const res = await fetch(`https://api.github.com${url}`, {
    method,
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'factory-merge' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url}: ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

async function all(token, url, key) {
  const out = [];
  for (let page = 1; ; page++) {
    const data = await api(token, 'GET', `${url}${url.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    const items = key ? data[key] : data;
    out.push(...items);
    if (items.length < 100) return out;
  }
}

async function fileAt(token, repo, file, ref) {
  try {
    const data = await api(token, 'GET', `/repos/${repo}/contents/${file}?ref=${ref}`);
    return Buffer.from(data.content, 'base64').toString('utf8');
  } catch {
    return undefined;
  }
}

async function main(argv) {
  const arg = (name) => argv[argv.indexOf(name) + 1];
  const prNumber = Number(arg('--pr'));
  const sha = String(arg('--sha') ?? '');
  const dryRun = argv.includes('--dry-run');
  const token = process.env.FOUNDER_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!Number.isInteger(prNumber) || prNumber <= 0) throw new Error('--pr must be a pull request number');
  if (!token) throw new Error('FOUNDER_TOKEN is not set: the factory-merge environment has no secret');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? '')) throw new Error('GITHUB_REPOSITORY is not owner/name');

  const pr = await api(token, 'GET', `/repos/${repo}/pulls/${prNumber}`);
  const taskId = taskOf(pr.body);
  const files = (await all(token, `/repos/${repo}/pulls/${prNumber}/files`)).flatMap((f) => [f.filename, f.previous_filename].filter(Boolean));
  // the rules come from main, never from the change under review
  const codeowners = (await fileAt(token, repo, '.github/CODEOWNERS', pr.base.sha)) ?? '';
  const tasks = 'docs/product/tasks.yaml';
  const [tasksBase, tasksHead] = files.includes(tasks) ? [await fileAt(token, repo, tasks, pr.base.sha), await fileAt(token, repo, tasks, sha)] : [];
  const checkRuns = await all(token, `/repos/${repo}/commits/${sha}/check-runs`, 'check_runs');
  const comments = await all(token, `/repos/${repo}/issues/${prNumber}/comments`);
  const result = decide({ sha, pr, files, codeowners, tasksBase, tasksHead, taskId, checkRuns, comments });

  const lines = result.ok ? [`Lands ${sha} of #${prNumber}.`] : [`Does not land #${prNumber}:`, ...result.reasons.map((r) => `- ${r}`)];
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
  if (!result.ok || dryRun) return result.ok ? 0 : 2;

  const note = `Approved by the factory's merge stage (ADR-0047) for ${sha}: every check on it is green, and the factory's audit, review and e2e verdicts are for this commit. No human read this diff.`;
  await api(token, 'POST', `/repos/${repo}/pulls/${prNumber}/reviews`, { commit_id: sha, event: 'APPROVE', body: note });
  const merged = await api(token, 'PUT', `/repos/${repo}/pulls/${prNumber}/merge`, { merge_method: 'squash', sha });
  console.log(`merged as ${merged.sha}`);
  return 0;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      console.error(`factory-merge: ${e.message}`);
      process.exit(1);
    },
  );
}
