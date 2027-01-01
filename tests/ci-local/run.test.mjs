// pnpm ci:local's job limits and container (tools/ci-local/run.mjs, FD-004, G-076).
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildArgs, containerArgs, imageTag, jobArgs, keepWheels, localLimit, pastCiLimit, pullRequestText, REQUIREMENTS, wheelArgs } from '../../tools/ci-local/run.mjs';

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

  it("keeps pnpm's cache inside the cache volume, so a second run does not ask the registry about each package (FD-022)", () => {
    const args = containerArgs({ name: 'n', gitDir: '/g', dir: '/d', image: 'img', jobId: 'workspace-gate' });
    const cache = args.indexOf('pnpm_config_cache_dir=/home/runner/.local/share/pnpm/cache');
    assert.equal(args[cache - 1], '-e');
    assert.ok(cache < args.indexOf('img'));
  });

  it('T0-148: the browser is kept in the cache volume', () => {
    const args = containerArgs({ name: 'n', gitDir: '/g', dir: '/d', image: 'img', jobId: 'harness-gate' });
    const browsers = args.find((a) => a.startsWith('PLAYWRIGHT_BROWSERS_PATH='));
    assert.ok(browsers?.startsWith('PLAYWRIGHT_BROWSERS_PATH=/home/runner/.local/share/pnpm/'), `the browser is inside the volume: ${browsers}`);
    assert.equal(args[args.indexOf(browsers) - 1], '-e');
  });

  it('TM-037: the Docker socket is mounted only when asked for', () => {
    const args = (docker, readGroup) => jobArgs({ name: 'n', gitDir: '/g', dir: '/d', image: 'img', job: { id: 'harness-gate', docker } }, readGroup);
    const without = args(false, () => assert.fail('a job that did not ask needs no group'));
    assert.ok(!without.join(' ').includes('docker.sock'), 'a job that did not ask cannot reach Docker');

    assert.deepEqual(args(true, (image) => `group of ${image}`), without.toSpliced(without.indexOf('img'), 0,
      '-v', '/var/run/docker.sock:/var/run/docker.sock', '--group-add', 'group of img',
      '--add-host', 'host.docker.internal:host-gateway', '-e', 'TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal'));
  });

  it('T0-148: a change of the Dockerfile or of any pinned version gives the image another name', () => {
    const pins = (node, pnpm, playwright) => buildArgs({
      devEngines: { runtime: { version: node }, packageManager: { version: pnpm } }, devDependencies: { '@playwright/test': playwright } });
    const tags = [
      imageTag('FROM a', pins('1', '2', '3')), imageTag('FROM b', pins('1', '2', '3')),
      imageTag('FROM a', pins('9', '2', '3')), imageTag('FROM a', pins('1', '9', '3')), imageTag('FROM a', pins('1', '2', '9')),
    ];

    assert.equal(new Set(tags).size, tags.length, tags.join());
    for (const tag of tags) assert.match(tag, /^brand-platform-ci-local:[0-9a-f]{12}$/);
    assert.equal(imageTag('FROM a', pins('1', '2', '3')), tags[0], 'the same image keeps its name');
  });

  it('T0-148: the image gets the libraries of Chromium that the pinned Playwright lists', () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
    const args = buildArgs(pkg);
    const given = args.indexOf(`PLAYWRIGHT_VERSION=${pkg.devDependencies['@playwright/test']}`);
    assert.equal(args[given - 1], '--build-arg');

    const dockerfile = readFileSync(path.join(root, 'tools/ci-local/Dockerfile'), 'utf8');
    assert.match(dockerfile, /^ARG PLAYWRIGHT_VERSION\r?$/m);
    assert.match(dockerfile, /^RUN npx --yes "playwright@\$\{PLAYWRIGHT_VERSION\}" install-deps chromium /m);
  });

  it('judges the pull request text its caller names, which no pull request has before the first push (FD-018)', (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'ci-local-text-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = path.join(dir, 'pr-text.json');
    writeFileSync(file, JSON.stringify({ title: 'feat(x): y', body: 'Task: T0-001', other: 1 }));

    assert.deepEqual(pullRequestText('feat/t0-001-x', file), { title: 'feat(x): y', body: 'Task: T0-001' });
  });

  const VOLUME = 'brand-platform-ci-local-pnpm-store:/home/runner/.local/share/pnpm';
  const WHEELS = '/home/runner/.local/share/pnpm/pip-wheels';
  const pipVars = (options) => containerArgs({ name: 'n', gitDir: '/g', dir: '/d', image: 'img', jobId: 'docs-gate', ...options }).filter((a) => a.startsWith('PIP_'));

  it('installs only the kept Python packages when all are kept, and asks PyPI as GitHub does when not (FD-015)', () => {
    // an index that answers makes pip prefer PyPI's file, and a failed download of it then fails the job (FD-015)
    assert.deepEqual(pipVars({ wheels: true }), ['PIP_NO_INDEX=1', `PIP_FIND_LINKS=${WHEELS}`]);
    assert.deepEqual(pipVars({}), []);
  });

  it('keeps the Python packages in the cache volume, and asks PyPI only for a missing one (FD-015)', () => {
    const args = wheelArgs({ name: 'n', dir: '/d', image: 'img' });
    assert.ok(args.includes(VOLUME));
    const [offline, online] = args.at(-1).split('||');
    assert.ok(offline.startsWith(`mkdir -p ${WHEELS} && `));
    for (const attempt of [offline, online]) assert.ok(attempt.includes(`--find-links ${WHEELS} -d ${WHEELS} -r /ci/requirements.txt`), attempt);
    assert.ok(offline.includes('--no-index'));
    assert.ok(online.includes('timeout 120 pip download') && !online.includes('--no-index'));
  });

  it('says so and lets the jobs download when the packages could not be kept (FD-015)', () => {
    const keep = (result, requirements = () => 'A==1') => {
      const lines = [];
      const files = {};
      const kept = keepWheels({ name: 'n', dir: '/d', image: 'img', requirements }, {
        run: () => result, write: (file, text) => (files[path.basename(file)] = text), log: (line) => lines.push(line) });
      return { kept, lines, files };
    };
    assert.deepEqual(keep({ status: 0 }), { kept: true, lines: [], files: { 'requirements.txt': 'A==1\n' } });
    const failed = keep({ status: 1, stderr: 'WARNING: retrying\nERROR: no network\n' });
    assert.equal(failed.kept, false);
    assert.match(failed.lines[0], /each job downloads them: ERROR: no network$/);
    const conflict = keep({ status: 0 }, () => {
      throw new Error('git merge-tree: conflict');
    });
    assert.equal(conflict.kept, false, 'unknown requirements are not kept ones');
  });

  it('keeps the packages of every requirements file ci.yml installs (FD-015)', () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const installs = readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8').split('\n').filter((l) => l.includes('pip install'));
    assert.ok(installs.length > 0);
    for (const line of installs) assert.ok(line.trim().endsWith(` -r ${REQUIREMENTS}`), line.trim());
    const pins = readFileSync(path.join(root, REQUIREMENTS), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    for (const pin of pins) assert.match(pin, /^[\w.-]+==[\w.]+$/, 'an exact version, so a kept package is never an older one');
  });
});
