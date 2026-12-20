// The fixed, seeded, synthetic catalogue for the benchmark (S-001 plan (2), AC-16, AC-26): the same offers both arms
// load (packages/s001-sample buildCatalogue), written for the k6 container to read.
// Usage: node spikes/s-001/bench/dataset.mjs --seed 20261220 [--out <file>]  (needs `pnpm --filter @repo/s001-sample build`)
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(here, '../../..');

export async function catalogue(seed) {
  const sample = await import(pathToFileURL(path.join(REPO, 'packages/s001-sample/dist/dataset.js')).href);
  return sample.buildCatalogue(seed);
}

export async function writeCatalogue(seed, out) {
  mkdirSync(path.dirname(out), { recursive: true });
  const offers = await catalogue(seed);
  writeFileSync(out, `${JSON.stringify({ seed, offers })}\n`);
  return offers.length;
}

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const seed = Number(arg('seed', '20261220'));
  const out = path.resolve(arg('out', path.join(REPO, '.tmp-s001/bench/data/catalogue.json')));
  const count = await writeCatalogue(seed, out);
  console.log(`wrote ${count} synthetic offers (seed ${seed}) to ${out}`);
}
