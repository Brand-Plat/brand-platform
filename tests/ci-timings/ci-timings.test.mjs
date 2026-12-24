// tools/ci-timings.mjs: how long CI makes a change wait, its budget, and Nightly's one issue (FD-015).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { BUDGET, issueAction, judge, LABEL, main, MIN_RUNS, openCauses, percentile, summarise } from '../../tools/ci-timings.mjs';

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
    assert.deepEqual(judge({ pull_request: of(MIN_RUNS, BUDGET.p50) }), { failing: {}, well: ['pull_request'] });
    const over = judge({ pull_request: of(MIN_RUNS, BUDGET.p95 + 1), merge_group: of(MIN_RUNS, BUDGET.p95) });
    assert.deepEqual(Object.values(over.failing).flat().map((p) => p.split(' wait')[0]), ['pull_request: p50', 'pull_request: p95', 'merge_group: p50']);
    assert.deepEqual(judge({ pull_request: of(MIN_RUNS - 1, 60), merge_group: summarise([]) }), { failing: {}, well: [] }, 'neither failing nor well');
  });
});

describe("Nightly's issue", () => {
  it('opens once, and each cause stays on it until a window shows that cause is well', () => {
    const slow = { merge_group: ['x'] };
    assert.deepEqual(issueAction({ failing: slow, well: ['pull_request'] }), { action: 'open', causes: ['merge_group'] });
    assert.deepEqual(issueAction({ failing: {}, well: ['pull_request'] }), { action: null, causes: [] });
    assert.deepEqual(issueAction({ failing: {}, well: ['pull_request', 'nightly'] }, ['merge_group', 'nightly']), { action: 'update', causes: ['merge_group'] }, 'too few merges to say the queue is fixed');
    assert.deepEqual(issueAction({ failing: {}, well: ['merge_group'] }, ['merge_group']), { action: 'close', causes: [] });
    assert.deepEqual(openCauses('text\n\n<!-- ci-health: nightly merge_group -->'), ['nightly', 'merge_group']);
    assert.deepEqual(openCauses('someone rewrote it'), ['nightly', 'timings', 'pull_request', 'merge_group']);
  });

  const own = { repository: { full_name: 'o/r' }, head_repository: { full_name: 'o/r' }, run_attempt: 1, run_started_at: at(0) };
  // minutes: the wait of each run, by event (FD-015)
  const github = ({ minutes = {}, issues = [], fail = () => false, extra = [] } = {}) => {
    const calls = [];
    const runs = Object.entries(minutes).flatMap(([event, waits]) => waits.map((m, i) => ({ ...own, id: `${event}-${i}`, event, m })));
    const api = async (url, ...args) => {
      calls.push([url, ...args]);
      if (fail(url)) throw new Error('Command failed: gh api x\ngh: Bad Gateway (HTTP 502)\n');
      const event = /event=(\w+)/.exec(url)?.[1];
      if (event) {
        const page = Number(/&page=(\d+)/.exec(url)[1]);
        return { workflow_runs: [...runs.filter((r) => r.event === event), ...extra].slice((page - 1) * 100, page * 100) };
      }
      const id = /runs\/([\w-]+)\/jobs/.exec(url)?.[1];
      if (id) return { jobs: [job('a', 0, runs.find((r) => r.id === id).m * 60)] };
      return url.includes('/issues?') ? issues : {};
    };
    return { api, calls, writes: () => calls.filter((c) => c.length > 1) };
  };
  const nightly = (hub, tests, argv = ['--hours', '24', '--issue']) => main(argv, { api: hub.api, now: START, log: () => {}, sleep: async () => {},
    env: { GITHUB_SERVER_URL: 'https://github.test', GITHUB_REPOSITORY: 'o/r', GITHUB_RUN_ID: '9', NIGHTLY_TESTS: tests } });

  it('opens for a failed night, with its label made first and its cause marked', async () => {
    const hub = github();
    assert.equal(await nightly(hub, 'failure'), 0);
    assert.ok(hub.calls[0][0].endsWith(`created=${encodeURIComponent('>=2026-12-23T10:00:00Z')}`), hub.calls[0][0]);
    const [label, issue] = hub.writes();
    assert.ok(label[0].endsWith('/labels') && label.includes(`name=${LABEL}`), label.join(' '));
    const body = issue.find((a) => a.startsWith('body='));
    assert.match(body, /^body=- Nightly's tests ended with failure/);
    assert.deepEqual(openCauses(body), ['nightly']);
    assert.ok(issue.includes(`labels[]=${LABEL}`));
  });

  it('still reports a failed night when the timings cannot be read, and says so', async () => {
    const hub = github({ minutes: { pull_request: [1] }, fail: (url) => url.includes('/jobs?') });
    assert.equal(await nightly(hub, 'failure'), 1);
    const body = hub.writes().at(-1).find((a) => a.startsWith('body='));
    assert.match(body, /Nightly's tests ended with failure\n- CI's timings could not be read: gh: Bad Gateway \(HTTP 502\)\n/);
    assert.equal(hub.calls.filter(([url]) => url.includes('/jobs?')).length, 3, 'a read is tried three times');
  });

  it('stays open while the slow merge queue has too few runs to judge, and closes once it is judged well', async () => {
    const issues = [{ number: 4, body: 'x\n\n<!-- ci-health: merge_group -->' }];
    const quiet = github({ issues, minutes: { pull_request: Array(6).fill(1), merge_group: Array(4).fill(9) } });
    await nightly(quiet, 'success');
    assert.ok(!quiet.writes().flat().includes('state=closed'));
    assert.ok(!quiet.writes().some(([url]) => url.endsWith('/comments')), 'nothing new to say');
    const fixed = github({ issues, minutes: { merge_group: Array(MIN_RUNS).fill(1) } });
    await nightly(fixed, 'success');
    assert.ok(fixed.writes().flat().includes('state=closed'));
    assert.match(fixed.writes()[0].at(-1), /^body=Well again: merge_group\. Run: /, 'it claims only what it saw');
  });

  it('counts every page of runs, but no re-run and no run of a fork', async () => {
    const lines = [];
    const extra = [{ ...own, id: 'again', run_attempt: 2 }, { ...own, id: 'fork', head_repository: { full_name: 'x/r' } }, { ...own, id: 'gone', head_repository: null }];
    const hub = github({ minutes: { pull_request: Array(150).fill(1) }, extra });
    await main(['--json'], { api: hub.api, env: {}, now: START, log: (text) => lines.push(text) });
    assert.equal(JSON.parse(lines[0]).report.pull_request.runs, 150);
  });

  it('writes nothing without --issue, and nothing on a good night', async () => {
    for (const argv of [[], ['--issue']]) {
      const hub = github();
      await nightly(hub, 'success', argv);
      assert.deepEqual(hub.writes(), []);
    }
  });

  it('is filed by a job that runs however the tests ended, installs nothing, and alone may write issues', () => {
    const { jobs, permissions } = parse(readFileSync(path.join(ROOT, '.github/workflows/nightly.yml'), 'utf8'));
    const health = jobs['ci-health'];
    assert.equal(health.needs, 'property-tests');
    assert.equal(health.if, "always() && github.ref == 'refs/heads/main'", 'a run on another branch leaves the issue alone (FD-015)');
    assert.deepEqual(permissions, { contents: 'read' });
    assert.equal(jobs['property-tests'].permissions, undefined);
    assert.deepEqual(health.permissions, { contents: 'read', actions: 'read', issues: 'write' });
    assert.equal(health.steps.length, 2);
    assert.equal(health.steps[1].run, 'node tools/ci-timings.mjs --hours 24 --issue');
    assert.equal(health.steps[1].env.NIGHTLY_TESTS, '${{ needs.property-tests.result }}');
  });
});
