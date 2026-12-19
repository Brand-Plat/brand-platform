#!/usr/bin/env node
// The last step of the factory's merge (factory/DECISIONS.md): approve one commit with the founder's token and add it to
// main's merge queue, pinned to that commit (T0-154). The queue squash-merges it once the gates pass on top of main.
// It is the last step of .github/workflows/factory-merge.yml, after tools/factory/merge-gate.mjs found the commit may
// land. That job holds the token, so it installs no packages and checks out only these scripts, which import nothing
// but Node's built-ins: no dependency's code ever runs next to the token.
// Before using the token it re-checks two things GitHub could have changed since the decision step: the environment still
// admits `main` alone, and the pull request's head is still the reviewed SHA.
//   node tools/factory/land.mjs   (environment: FOUNDER_TOKEN, GITHUB_REPOSITORY, PR_NUMBER, REVIEWED_SHA)
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const ENVIRONMENT = 'factory-merge';

/** True only when the environment admits deployments from the branch `main` and nothing else. */
export function branchPolicyOk(environment, policies) {
  const p = environment?.deployment_branch_policy;
  if (!p || p.protected_branches !== false || p.custom_branch_policies !== true) return false;
  return policies.length === 1 && policies[0].name === 'main' && (policies[0].type ?? 'branch') === 'branch';
}

/** The GraphQL request that adds a pull request to the merge queue, only while its head is still `sha`. */
export function enqueueRequest(pullRequestId, sha) {
  return {
    query: 'mutation($id: ID!, $sha: GitObjectID!) { enqueuePullRequest(input: { pullRequestId: $id, expectedHeadOid: $sha }) { mergeQueueEntry { position state } } }',
    variables: { id: pullRequestId, sha },
  };
}

/**
 * What GitHub's answer to enqueueRequest means: `queued`, `commit` when the head is no longer the reviewed SHA (the run
 * goes back through the checks), or `blocked` for anything else, which the founder looks at.
 */
export function enqueueResult(response, sha) {
  const entry = response?.data?.enqueuePullRequest?.mergeQueueEntry;
  if (entry && !response.errors?.length) return { result: 'queued', detail: `${sha} at position ${entry.position}` };
  const message = (response?.errors ?? []).map((e) => e.message).join('; ') || 'GitHub did not add the pull request to the merge queue';
  return { result: /\bhead\b/i.test(message) ? 'commit' : 'blocked', detail: message };
}

/** Why the commit may not land now, or null. */
export function landProblem({ sha, pr, environment, policies }) {
  if (!/^[0-9a-f]{40}$/.test(sha)) return `'${sha}' is not a full commit SHA`;
  if (!branchPolicyOk(environment, policies)) return `the ${ENVIRONMENT} environment must admit the branch main alone (Settings, Environments, Deployment branches: Selected branches, main)`;
  if (pr.state !== 'open') return `the pull request is ${pr.state}, not open`;
  if (pr.head?.sha !== sha) return `the head is ${pr.head?.sha}, not the reviewed ${sha}`;
  return null;
}

async function api(token, method, url, body) {
  const res = await fetch(`https://api.github.com${url}`, {
    method,
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'factory-merge' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw Object.assign(new Error(`${method} ${url}: ${res.status} ${text.slice(0, 300)}`), { status: res.status });
  return text ? JSON.parse(text) : null;
}

function report(result, detail) {
  // the local runtime reads this line from the run log (tools/factory/runtime/stages.mjs)
  const line = `FACTORY-MERGE-RESULT: ${result} ${detail}`;
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
}

async function main() {
  const token = process.env.FOUNDER_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY ?? '';
  const pr = Number(process.env.PR_NUMBER);
  const sha = String(process.env.REVIEWED_SHA ?? '');
  if (!token) return report('setup', 'the factory-merge environment has no FOUNDER_MERGE_TOKEN secret'), 1;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !Number.isInteger(pr) || pr <= 0) return report('setup', 'GITHUB_REPOSITORY or PR_NUMBER is malformed'), 1;
  const environment = await api(token, 'GET', `/repos/${repo}/environments/${ENVIRONMENT}`);
  const policies = environment?.deployment_branch_policy?.custom_branch_policies
    ? (await api(token, 'GET', `/repos/${repo}/environments/${ENVIRONMENT}/deployment-branch-policies?per_page=100`)).branch_policies
    : [];
  const pull = await api(token, 'GET', `/repos/${repo}/pulls/${pr}`);
  const problem = landProblem({ sha, pr: pull, environment, policies });
  if (problem) return report(problem.startsWith('the head') ? 'commit' : 'setup', problem), 1;
  const note = `Approved by the factory's merge stage (factory/DECISIONS.md) for ${sha}: every check on it is green, and the factory's audit, review and e2e verdicts are for this commit. No human read this diff.`;
  await api(token, 'POST', `/repos/${repo}/pulls/${pr}/reviews`, { commit_id: sha, event: 'APPROVE', body: note });
  // main requires the merge queue, which refuses a direct merge; the queue merges the commit once the gates pass on
  // top of main and the entries ahead of it (.github/rulesets/main.json, T0-154)
  const { result, detail } = enqueueResult(await api(token, 'POST', '/graphql', enqueueRequest(pull.node_id, sha)), sha);
  report(result, detail);
  return result === 'queued' ? 0 : 1;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().then(
    (code) => process.exit(code),
    (e) => {
      report('setup', e.message);
      process.exit(1);
    },
  );
}
