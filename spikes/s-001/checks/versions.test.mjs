// S-001 AC-12 and AC-13: the nestjs-zod check evidence, no peer overrides, only the accepted peer warnings, and every
// new package confirmed with `pnpm view` and registered. Run: node --test spikes/s-001/checks/versions.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const BASE = '05e9ac73208255e2b71bd114a1b6641478f4d917';
const read = (rel) => readFileSync(path.join(REPO, rel), 'utf8');
const json = (rel) => JSON.parse(read(rel));
const versions = json('spikes/s-001/evidence/versions.json');

const RUNTIME = ['@nestjs/core', '@nestjs/common', '@nestjs/platform-fastify', '@nestjs/swagger', 'nestjs-zod', 'reflect-metadata', 'rxjs', 'zod', 'fastify', '@fastify/swagger', 'fastify-type-provider-zod'];
const DEV = ['openapi-typescript', 'openapi-fetch'];
const CHAIN = ['@nestjs/core', '@nestjs/common', '@nestjs/platform-fastify', '@nestjs/swagger', 'nestjs-zod', 'zod'];
const MANIFESTS = ['apps/server/package.json', 'apps/s001-arm-fastify/package.json', 'packages/s001-sample/package.json', 'packages/s001-clients/package.json'];
const declared = Object.assign({}, ...MANIFESTS.map((m) => ({ ...json(m).dependencies, ...json(m).devDependencies })));

/** The founder's accepted unmet peers (answers of 2026-12-20) and the one already on main. */
const ACCEPTED_PEERS = ['. @typescript/native', 'apps/server @nestjs/common', 'apps/server @nestjs/swagger', 'packages/s001-clients typescript'];

function unmetPeers(log) {
  let project = null;
  const found = [];
  for (const line of log.split('\n')) {
    const heading = /^(\.|[a-z][\w./-]*)$/.exec(line.trim());
    if (heading && !line.startsWith(' ')) project = heading[1];
    const peer = /✕ unmet peer (\S+)/.exec(line);
    if (peer) found.push(`${project} ${peer[1]}`);
  }
  return found.sort();
}

describe('S-001 AC-12 the nestjs-zod check', () => {
  it('S-001 AC-12 each chain version is the newest stable allowed by the release age on the recorded date', () => {
    const cutoff = Date.parse(versions.releaseAgeCutoff);
    const rows = CHAIN.map((name) => {
      const p = versions.packages[name];
      // a newer latest needs its recorded publish time after the cutoff; a missing time fails (Date.parse gives NaN)
      return [name, declared[name], Date.parse(p.newestAllowedPublished) <= cutoff, p.latest === p.newestAllowed || Date.parse(p.latestPublished) > cutoff];
    });
    assert.deepEqual(rows, CHAIN.map((name) => [name, versions.packages[name].newestAllowed, true, true]));
  });

  it('S-001 AC-12 the evidence holds the date, the rule, the result and the release notes', () => {
    const notes = versions.releaseNotes?.nestjsZod;
    assert.deepEqual(
      [versions.spikeDate, versions.minimumReleaseAgeMinutes, versions.result.nestjsZodDeclaresCurrentNestMajor, notes?.releasesPage, notes?.openRequestsForNestjs12?.length],
      ['2026-12-20', 4320, false, 'https://github.com/BenLorantfy/nestjs-zod/releases', 3],
    );
  });

  it('S-001 AC-12 no override field exists', () => {
    const root = json('package.json');
    const workspace = read('pnpm-workspace.yaml');
    const fields = [root.pnpm?.overrides, root.pnpm?.peerDependencyRules, root.pnpm?.packageExtensions, root.overrides, root.resolutions];
    assert.deepEqual([fields.every((f) => f === undefined), /^(overrides|peerDependencyRules|packageExtensions):/m.test(workspace)], [true, false]);
  });

  it('S-001 AC-12 install log shows a frozen install and only the accepted unmet peers', () => {
    const log = read('spikes/s-001/evidence/install.log');
    assert.deepEqual([/Lockfile is up to date/.test(log), unmetPeers(log)], [true, ACCEPTED_PEERS]);
  });
});

describe('S-001 AC-13 dependency checks', () => {
  it('S-001 AC-13 every new package has a pnpm view record with its maintainer count', () => {
    const rows = [...RUNTIME, ...DEV].map((name) => {
      const p = versions.packages[name];
      return [name, Array.isArray(p?.maintainers) && p.maintainers.length > 0, typeof p?.newestAllowedPublished, declared[name] === p?.newestAllowed];
    });
    assert.deepEqual(rows, [...RUNTIME, ...DEV].map((name) => [name, true, 'string', true]));
  });

  it('S-001 AC-13 every register row added on this branch carries the spike-only approval text', () => {
    const diff = spawnSync('git', ['diff', BASE, '--', 'docs/architecture/DEPENDENCY_REGISTER.md'], { cwd: REPO, encoding: 'utf8' }).stdout;
    const added = diff.split('\n').filter((l) => l.startsWith('+|'));
    const names = added.map((l) => /^\+\| `([^`]+)`/.exec(l)?.[1]).sort();
    const bad = added.filter((l) => !l.includes('founder decision 2026-12-20, S-001 spike branch only') || !/\| approved \|\s*$/.test(l));
    assert.deepEqual([names, bad], [[...RUNTIME].sort(), []]);
  });

  it('S-001 AC-13 no dependency outside the approved list is declared by the spike packages', () => {
    const allowed = new Set([...RUNTIME, ...DEV, '@repo/s001-sample', '@repo/test-support', 'vitest']);
    assert.deepEqual(Object.keys(declared).filter((d) => !allowed.has(d)), []);
  });
});
