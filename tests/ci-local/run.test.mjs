// pnpm ci:local's job limits and container (tools/ci-local/run.mjs, FD-004, G-076).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { containerArgs, localLimit, pastCiLimit, REQUIREMENTS, wheelArgs } from '../../tools/ci-local/run.mjs';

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

  it('installs the Python packages kept in the cache volume when PyPI does not answer (FD-015)', () => {
    const volume = 'brand-platform-ci-local-pnpm-store:/home/runner/.local/share/pnpm';
    const job = containerArgs({ name: 'n', gitDir: '/g', dir: '/d', image: 'img', jobId: 'docs-gate' });
    const links = job.find((a) => a.startsWith('PIP_FIND_LINKS='))?.split('=')[1];
    assert.ok(links?.startsWith('/home/runner/.local/share/pnpm/'), `kept inside the volume: ${links}`);
    assert.ok(!job.some((a) => a.startsWith('PIP_NO_INDEX')), 'a version that is not kept yet still comes from PyPI');

    const keep = wheelArgs({ name: 'n', dir: '/d', image: 'img' });
    assert.ok(keep.includes(volume));
    const [offline, online] = keep.at(-1).split('||');
    assert.ok(offline.includes(`-d ${links} `) && offline.includes('--no-index'), 'kept where the jobs look, and PyPI is not asked for what is there');
    assert.ok(online.includes(`-d ${links} `) && !online.includes('--no-index'));
  });

  it('keeps the packages of every requirements file ci.yml installs (FD-015)', () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const installs = readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8').split('\n').filter((l) => l.includes('pip install'));
    assert.ok(installs.length > 0);
    for (const line of installs) assert.ok(line.trim().endsWith(` -r ${REQUIREMENTS}`), line.trim());
  });
});
