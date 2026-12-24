// tools/ci-timings.mjs: how long CI makes a change wait, its budget, and Nightly's one issue (FD-015).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { BUDGET, issueAction, judge, LABEL, main, MIN_RUNS, percentile, summarise } from '../../tools/ci-timings.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const START = Date.parse('2026-12-24T10:00:00Z');
const at = (s) => new Date(START + s * 1000).toISOString();
const job = (name, from, to, extra = {}) => ({ name, conclusion: 'success', created_at: at(0), started_at: at(from), completed_at: at(to), steps: [], ...extra });
const run = (...jobs) => ({ startedAt: at(0), jobs });

describe('the CI timing report', () => {
  it('waits until the last job ends, and splits a job into queue and run time', () => {
    const slow = job('slow', 10, 310, { steps: [{ name: 'test', started_at: at(20), completed_at: at(300) }] });
    const skipped = job('skipped', 0, 9000, { conclusion: 'skipped' });
    const r = summarise([run(job('quick', 5, 15), slow, skipped)]);
    assert.deepEqual(r.wait, { p50: 310, p95: 310 });
    assert.deepEqual(r.jobs.map((j) => [j.name, j.p50, j.queue.p50]), [['slow', 300, 10], ['quick', 10, 5]]);
    assert.deepEqual(r.steps, [{ name: 'slow / test', p50: 280, p95: 280 }]);
  });

  it('takes percentiles by nearest rank, so the p95 is a wait that happened', () => {
    const values = Array.from({ length: 20 }, (_, i) => 20 - i);
    assert.equal(percentile(values, 0.5), 10);
    assert.equal(percentile(values, 0.95), 19);
    assert.equal(percentile([7], 0.95), 7);
  });

  it('names each percentile over its budget, passes one exactly on it, and does not judge a few runs', () => {
    const of = (n, minutes) => summarise(Array.from({ length: n }, () => run(job('a', 0, minutes * 60))));
    assert.deepEqual(judge({ pull_request: of(MIN_RUNS, BUDGET.p50) }), { judged: true, problems: [] });
    const over = judge({ pull_request: of(MIN_RUNS, BUDGET.p95 + 1), merge_group: of(MIN_RUNS, BUDGET.p95) });
    assert.deepEqual(over.problems.map((p) => p.split(' wait')[0]), ['pull_request: p50', 'pull_request: p95', 'merge_group: p50']);
    assert.deepEqual(judge({ pull_request: of(MIN_RUNS - 1, 60), merge_group: summarise([]) }), { judged: false, problems: [] });
  });
});

describe("Nightly's issue", () => {
  it('opens once, is updated while the problem lasts, and closes only on evidence', () => {
    const problems = ['x'];
    assert.equal(issueAction({ problems, judged: true, open: false }), 'open');
    assert.equal(issueAction({ problems, judged: false, open: true }), 'update');
    assert.equal(issueAction({ problems: [], judged: true, open: true }), 'close');
    assert.equal(issueAction({ problems: [], judged: false, open: true }), null, 'too few runs to say it is fixed');
    assert.equal(issueAction({ problems: [], judged: true, open: false }), null);
  });

  const github = (issues = []) => {
    const calls = [];
    const api = async (url, ...args) => {
      calls.push([url, ...args]);
      if (url.includes('/workflows/ci.yml/runs')) return { workflow_runs: [{ id: 1, run_attempt: 1, run_started_at: at(0) }, { id: 2, run_attempt: 2, run_started_at: at(0) }] };
      if (url.includes('/jobs')) return { jobs: [job('a', 0, 60)] };
      return url.includes('/issues?') ? issues : {};
    };
    return { api, calls };
  };
  const env = { GITHUB_SERVER_URL: 'https://github.test', GITHUB_REPOSITORY: 'o/r', GITHUB_RUN_ID: '9' };

  it('reports a failed night, reads only first attempts, and asks for the runs of the window', async () => {
    const { api, calls } = github();
    const code = await main(['--hours', '24', '--issue'], { api, env: { ...env, NIGHTLY_TESTS: 'failure' }, now: START, log: () => {} });
    assert.equal(code, 0);
    assert.ok(calls[0][0].endsWith(`created=${encodeURIComponent('>=2026-12-23T10:00:00Z')}`), calls[0][0]);
    assert.ok(!calls.some(([url]) => url.includes('/runs/2/')), 'a re-run started late, so its wait says nothing');
    const opened = calls.find(([url, flag]) => url.endsWith('/issues') && flag === '-f');
    assert.ok(opened.some((a) => a.startsWith("body=- Nightly's tests ended with failure")), opened.join('\n'));
    assert.ok(opened.includes(`labels[]=${LABEL}`));
  });

  it('writes nothing without --issue, and nothing on a good night', async () => {
    for (const argv of [[], ['--issue']]) {
      const { api, calls } = github();
      await main(argv, { api, env: { ...env, NIGHTLY_TESTS: 'success' }, now: START, log: () => {} });
      assert.deepEqual(calls.filter((c) => c.length > 1), []);
    }
  });

  it('is filed by a job that runs however the tests ended, installs nothing, and alone may write issues', () => {
    const { jobs, permissions } = parse(readFileSync(path.join(ROOT, '.github/workflows/nightly.yml'), 'utf8'));
    const health = jobs['ci-health'];
    assert.equal(health.needs, 'property-tests');
    assert.equal(health.if, 'always()');
    assert.deepEqual(permissions, { contents: 'read' });
    assert.equal(jobs['property-tests'].permissions, undefined);
    assert.deepEqual(health.permissions, { contents: 'read', actions: 'read', issues: 'write' });
    assert.equal(health.steps.length, 2);
    assert.equal(health.steps[1].run, 'node tools/ci-timings.mjs --hours 24 --issue');
    assert.equal(health.steps[1].env.NIGHTLY_TESTS, '${{ needs.property-tests.result }}');
  });
});
