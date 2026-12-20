#!/usr/bin/env node
// pnpm factory:model: checks tools/factory/models/*.tla.ts with TLA-ts (factory/DECISIONS.md FD-004, a spike). TLA-ts
// is not a repository dependency: it has one maintainer and is weeks old, so this script installs the pinned version
// into a Docker volume, with install scripts off, and runs it in a Linux container with no network. On native Windows
// TLA-ts 0.0.21 overflows its stack even on its own README example; in Linux it checks the engine model in seconds.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const TLA_VERSION = '0.0.21'; // published 2026-12-10, past the three-day cooling-off (docs/security/SUPPLY_CHAIN.md)
const IMAGE = 'node:26-bookworm-slim';
const VOLUME = `brand-platform-tla-${TLA_VERSION}`;
const DIR = path.dirname(fileURLToPath(import.meta.url));

const docker = (args, opts = {}) => spawnSync('docker', args, { encoding: 'utf8', stdio: opts.stdio ?? 'pipe', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });

function main(files) {
  const models = files.length ? files : readdirSync(DIR).filter((f) => f.endsWith('.tla.ts'));
  if (docker(['info']).status !== 0) throw new Error('Docker is not running; TLA-ts runs in a Linux container');
  const installed = docker(['run', '--rm', '-v', `${VOLUME}:/tla`, IMAGE, 'test', '-x', '/tla/node_modules/.bin/tla']);
  if (installed.status !== 0) {
    const install = docker(['run', '--rm', '-v', `${VOLUME}:/tla`, '-w', '/tla', IMAGE, 'sh', '-c', `npm init -y >/dev/null && npm i -q --ignore-scripts --save-exact tla@${TLA_VERSION}`], { stdio: 'inherit' });
    if (install.status !== 0) throw new Error(`cannot install tla@${TLA_VERSION}`);
  }
  let failed = 0;
  for (const model of models) {
    console.log(`model: ${model}`);
    const out = docker(['run', '--rm', '--network', 'none', '-v', `${VOLUME}:/tla:ro`, '-v', `${DIR}:/models:ro`, '-w', '/tmp', IMAGE, 'sh', '-c', `cp /models/${path.basename(model)} . && /tla/node_modules/.bin/tla ${path.basename(model)}`], { stdio: 'inherit' });
    if (out.status !== 0) failed++;
  }
  if (failed) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(`factory:model: ${e.message}`);
    process.exit(1);
  }
}
