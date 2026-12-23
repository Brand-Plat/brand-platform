// Marks every open pull request that conflicts with main, and unmarks it once it merges again (factory/decisions/FD-010.md item 5).
// GitHub runs no CI on a pull request that conflicts with its base, so without a mark nothing says it is waiting on a merge.
// .github/workflows/conflicts.yml runs it each time main moves and every half hour, never on a pull request. It imports nothing but Node's built-ins.
import process from 'node:process';
import { pathToFileURL } from 'node:url';

export const LABEL = 'conflicts-with-main';

const QUERY = `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) {
  pullRequests(states: OPEN, first: 100) { nodes { number mergeable labels(first: 50) { nodes { name } } } } } }`;

/**
 * What to change on each pull request: mark one that conflicts and is not marked, with a comment saying what to do;
 * unmark one that merges and is marked. One whose state GitHub has not computed yet (UNKNOWN) is left as it is.
 */
export function plan(pulls, mainSha) {
  const actions = [];
  for (const pr of pulls) {
    const marked = pr.labels.includes(LABEL);
    if (pr.mergeable === 'CONFLICTING' && !marked)
      actions.push({
        number: pr.number,
        add: true,
        comment: `This pull request conflicts with main (as of ${mainSha.slice(0, 12)}), so GitHub runs no checks on it. Merge origin/main into the branch, resolve the conflicts and push; never rebase a pushed branch. This label goes when it merges cleanly again (factory/decisions/FD-010.md).`,
      });
    if (pr.mergeable === 'MERGEABLE' && marked) actions.push({ number: pr.number, remove: true });
  }
  return actions;
}

export async function main({ env = process.env, fetch = globalThis.fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), log = console.log, tries = 6 } = {}) {
  const repo = env.GITHUB_REPOSITORY;
  const [owner, name] = repo.split('/');
  const api = async (method, url, body) => {
    const res = await fetch(`https://api.github.com${url}`, {
      method,
      headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'factory-conflicts' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: res.status, data: res.status === 204 ? null : await res.json().catch(() => null) };
  };
  // GitHub computes mergeable lazily after main moves, answering UNKNOWN until it has (https://docs.github.com/en/graphql/reference/enums#mergeablestate)
  let pulls = [];
  for (let i = 0; i < tries; i++) {
    const out = await api('POST', '/graphql', { query: QUERY, variables: { owner, name } });
    if (out.status !== 200 || !out.data?.data) throw new Error(`the open pull requests could not be read: HTTP ${out.status} ${JSON.stringify(out.data?.errors ?? out.data)}`);
    pulls = out.data.data.repository.pullRequests.nodes.map((p) => ({ number: p.number, mergeable: p.mergeable, labels: p.labels.nodes.map((l) => l.name) }));
    if (!pulls.some((p) => p.mergeable === 'UNKNOWN')) break;
    await sleep(10000);
  }
  const actions = plan(pulls, env.GITHUB_SHA ?? '');
  if (actions.some((a) => a.add)) await api('POST', `/repos/${repo}/labels`, { name: LABEL, color: 'b60205', description: 'Conflicts with main; merge main into the branch (FD-010)' });
  for (const a of actions) {
    if (a.add) {
      // the comment first: a label that is set stops the next run from commenting, so a lost comment would never come (FD-010)
      const said = await api('POST', `/repos/${repo}/issues/${a.number}/comments`, { body: a.comment });
      if (said.status !== 201) throw new Error(`#${a.number} could not be told: HTTP ${said.status}`);
      const added = await api('POST', `/repos/${repo}/issues/${a.number}/labels`, { labels: [LABEL] });
      if (added.status !== 200) throw new Error(`#${a.number} could not be marked: HTTP ${added.status}`);
      log(`#${a.number}: conflicts with main, marked`);
    }
    if (a.remove) {
      const removed = await api('DELETE', `/repos/${repo}/issues/${a.number}/labels/${LABEL}`);
      if (removed.status !== 200 && removed.status !== 404) throw new Error(`#${a.number} could not be unmarked: HTTP ${removed.status}`);
      log(`#${a.number}: merges cleanly again, unmarked`);
    }
  }
  for (const p of pulls.filter((p) => p.mergeable === 'UNKNOWN')) log(`#${p.number}: GitHub has not computed whether it merges; left as it is`);
  return actions;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
