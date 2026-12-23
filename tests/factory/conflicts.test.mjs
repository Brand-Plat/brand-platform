// tools/factory/conflicts.mjs marks open pull requests that conflict with main (factory/decisions/FD-010.md item 5).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { LABEL, main, plan } from '../../tools/factory/conflicts.mjs';

const SHA = 'a'.repeat(40);

function github(answers) {
  const calls = [];
  const fetch = async (url, init) => {
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method: init.method, path: url.replace('https://api.github.com', ''), body, auth: init.headers.authorization });
    if (url.endsWith('/graphql')) {
      const nodes = answers.length > 1 ? answers.shift() : answers[0];
      return { status: 200, json: async () => ({ data: { repository: { pullRequests: { nodes } } } }) };
    }
    const created = init.method === 'POST' && (url.endsWith('/comments') || (url.endsWith('/labels') && !url.includes('/issues/')));
    return { status: created ? 201 : 200, json: async () => ({}) };
  };
  return { calls, fetch };
}

const pr = (number, mergeable, labels = []) => ({ number, mergeable, labels: { nodes: labels.map((name) => ({ name })) } });
const env = { GITHUB_REPOSITORY: 'o/r', GITHUB_TOKEN: 't', GITHUB_SHA: SHA };

describe('conflict marks on open pull requests', () => {
  it('marks a conflicting pull request once, unmarks one that merges again, and leaves the rest', () => {
    const actions = plan(
      [
        { number: 1, mergeable: 'CONFLICTING', labels: [] },
        { number: 2, mergeable: 'CONFLICTING', labels: [LABEL] },
        { number: 3, mergeable: 'MERGEABLE', labels: [LABEL] },
        { number: 4, mergeable: 'MERGEABLE', labels: [] },
        { number: 5, mergeable: 'UNKNOWN', labels: [LABEL] },
      ],
      SHA,
    );
    assert.deepEqual(
      actions.map((a) => [a.number, a.add ? 'add' : 'remove']),
      [
        [1, 'add'],
        [3, 'remove'],
      ],
    );
    assert.match(actions[0].comment, /conflicts with main \(as of aaaaaaaaaaaa\).*Merge origin\/main into the branch.*never rebase/s);
  });

  it('waits while GitHub has not computed mergeable, then labels and comments with the workflow token', async () => {
    const gh = github([[pr(7, 'UNKNOWN')], [pr(7, 'CONFLICTING'), pr(8, 'MERGEABLE', [LABEL])]]);
    let slept = 0;
    const actions = await main({ env, fetch: gh.fetch, sleep: async () => slept++, log: () => {} });
    assert.equal(slept, 1);
    assert.deepEqual(
      actions.map((a) => a.number),
      [7, 8],
    );
    const writes = gh.calls.filter((c) => c.path !== '/graphql').map((c) => `${c.method} ${c.path}`);
    assert.deepEqual(writes, ['POST /repos/o/r/labels', 'POST /repos/o/r/issues/7/comments', 'POST /repos/o/r/issues/7/labels', `DELETE /repos/o/r/issues/8/labels/${LABEL}`], 'the comment before the label');
    assert.ok(gh.calls.every((c) => c.auth === 'Bearer t'));
  });

  it('stops waiting after its tries and changes nothing for a state GitHub never computed', async () => {
    const gh = github([[pr(7, 'UNKNOWN', [LABEL])]]);
    const actions = await main({ env, fetch: gh.fetch, sleep: async () => {}, log: () => {}, tries: 3 });
    assert.deepEqual(actions, []);
    assert.equal(gh.calls.filter((c) => c.path === '/graphql').length, 3);
  });

  it('fails the job when GitHub refuses the read or the label, so a broken mark is not silent', async () => {
    await assert.rejects(main({ env, fetch: async () => ({ status: 401, json: async () => ({ message: 'Bad credentials' }) }), log: () => {} }), /could not be read: HTTP 401/);
    const gh = github([[pr(7, 'CONFLICTING')]]);
    const refusing = async (url, init) => (url.includes('/issues/7/labels') ? { status: 403, json: async () => ({}) } : gh.fetch(url, init));
    await assert.rejects(main({ env, fetch: refusing, sleep: async () => {}, log: () => {} }), /#7 could not be marked: HTTP 403/);
    // a comment that fails leaves no label, so the next run tries again (FD-010)
    const calls = [];
    const silent = async (url, init) => {
      calls.push(`${init.method} ${url}`);
      return url.endsWith('/issues/7/comments') ? { status: 500, json: async () => ({}) } : gh.fetch(url, init);
    };
    await assert.rejects(main({ env, fetch: silent, sleep: async () => {}, log: () => {} }), /#7 could not be told: HTTP 500/);
    assert.ok(!calls.some((c) => c.includes('/issues/7/labels')));
  });

  it('runs from main each time main moves and on a schedule, never on a pull request, whose checks it would join', () => {
    const workflow = readFileSync(new URL('../../.github/workflows/conflicts.yml', import.meta.url), 'utf8');
    const on = workflow.slice(workflow.indexOf('\non:'), workflow.indexOf('\npermissions:'));
    assert.match(on, /push:\n {4}branches: \[main\]/);
    assert.match(on, /schedule:/);
    assert.doesNotMatch(on, /pull_request/);
    assert.match(workflow, /ref: main/);
    assert.match(workflow, /permissions:\n {6}contents: read\n {6}pull-requests: write\n {6}issues: write\n/);
    assert.match(workflow, /run: node tools\/factory\/conflicts\.mjs/);
  });
});
