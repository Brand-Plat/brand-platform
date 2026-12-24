// pnpm ci:local's job limits and container (tools/ci-local/run.mjs, FD-004, G-076).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { containerArgs, localLimit, pastCiLimit, runTogether } from '../../tools/ci-local/run.mjs';

describe('local CI jobs that need no other job (FD-015)', () => {
  const jobs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  // each started job finishes when the test says so; stopping one ends it as a killed container does (FD-015)
  const machine = () => {
    const end = {};
    const stopped = [];
    const start = (job) => new Promise((resolve) => (end[job.id] = (status) => resolve({ status })));
    const stop = (job) => {
      stopped.push(job.id);
      end[job.id](137);
    };
    return { end, stopped, start, stop };
  };

  it('start together, and all pass', async () => {
    const m = machine();
    const done = runTogether(jobs, m);
    assert.deepEqual(Object.keys(m.end), ['a', 'b', 'c'], 'every job started before one finished');
    for (const id of ['c', 'a', 'b']) m.end[id](0);
    assert.deepEqual(await done, { a: 'success', b: 'success', c: 'success' });
    assert.deepEqual(m.stopped, []);
  });

  it('stop at the first failure, and a stopped job is cancelled, not failed', async () => {
    const m = machine();
    const lines = [];
    const done = runTogether(jobs, { ...m, report: (job, result) => lines.push(`${job.id} ${result}`) });
    m.end.a(0);
    await new Promise(setImmediate);
    m.end.b(1);
    assert.deepEqual(await done, { a: 'success', b: 'failure', c: 'cancelled' });
    assert.deepEqual(m.stopped, ['c']);
    assert.deepEqual(lines, ['a success', 'b failure', 'c cancelled']);
  });

  it('stop when one cannot start', async () => {
    const m = machine();
    const start = (job) => {
      if (job.id === 'b') throw new Error('disk full');
      return m.start(job);
    };
    const notes = [];
    const done = runTogether(jobs, { ...m, start, report: (job, result, { note }) => notes.push(note) });
    assert.deepEqual(await done, { a: 'cancelled', b: 'failure', c: 'cancelled' });
    assert.equal(notes[0], 'disk full');
  });

  it("report each job's own time, not the time since the first run began", async () => {
    let clock = 0;
    const took = [];
    const options = { ...machine(), now: () => clock, report: (job, result, { seconds }) => took.push([job.id, seconds]) };
    const start = async () => {
      clock += 900_000;
      return { status: 0 };
    };
    await runTogether([{ id: 'long' }], { ...options, start });
    await runTogether([{ id: 'gates' }], { ...options, start: async () => {
      clock += 2000;
      return { status: 0 };
    } });
    assert.deepEqual(took, [['long', 900], ['gates', 2]]);
  });

  it('all finish with --keep-going, so every failure is named', async () => {
    const m = machine();
    const done = runTogether(jobs, { ...m, keepGoing: true });
    m.end.a(1);
    m.end.b(1);
    m.end.c(0);
    assert.deepEqual(await done, { a: 'failure', b: 'failure', c: 'success' });
    assert.deepEqual(m.stopped, []);
  });
});

describe('a local CI job', () => {
  it("may run three times CI's limit here, and is still warned about when it ran past CI's own limit", () => {
    const job = { timeout: 15 };
    assert.equal(localLimit(job), 45);
    assert.equal(pastCiLimit(job, 15 * 60), '', "inside CI's 15 minutes there is nothing to report");
    assert.match(pastCiLimit(job, 15 * 60 + 1), /ran past CI's 15-minute limit/);
  });

  it("keeps pnpm's store inside the cache volume, so a second run installs without downloading", () => {
    const args = containerArgs({ name: 'n', gitDir: '/g', dir: '/d', image: 'img', jobId: 'workspace-gate' });
    const mount = args[args.indexOf('brand-platform-ci-local-pnpm-store:/home/runner/.local/share/pnpm') - 1];
    assert.equal(mount, '-v', 'the cache volume is mounted');
    const store = args.find((a) => a.startsWith('pnpm_config_store_dir='));
    assert.ok(store?.startsWith('pnpm_config_store_dir=/home/runner/.local/share/pnpm/'), `the store is inside the volume: ${store}`);
    assert.deepEqual(args.slice(-3), ['img', 'bash', '/ci/workspace-gate.sh']);
  });
});
