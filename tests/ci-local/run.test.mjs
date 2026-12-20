// pnpm ci:local's job limits and container (tools/ci-local/run.mjs, FD-004, G-076).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { containerArgs, localLimit, pastCiLimit } from '../../tools/ci-local/run.mjs';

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
