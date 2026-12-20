// S-001 AC-3: neither arm's production code, configuration, Dockerfile or start command uses a feature its vendor
// marks experimental, unstable or preview (ADR-0052).
// Run: node --test spikes/s-001/checks/no-experimental.test.mjs
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const DIRS = ['apps/server', 'apps/s001-arm-fastify', 'packages/s001-sample'];
const EXPERIMENTAL = /--experimental|--harmony|\bunstable_|"experimental[A-Za-z]*"\s*:|\bexperimental\w*\s*:/;

/** Every production file of a package: sources except tests, and its package.json, tsconfig and Dockerfile. */
function productionFiles(dir) {
  const src = readdirSync(path.join(REPO, dir, 'src'))
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .map((f) => `${dir}/src/${f}`);
  const config = ['package.json', 'tsconfig.json', 'Dockerfile'].map((f) => `${dir}/${f}`);
  return [...src, ...config].filter((f) => {
    try {
      readFileSync(path.join(REPO, f));
      return true;
    } catch {
      return false;
    }
  });
}

/** experimentalDecorators is the TypeScript flag ADR-0033 requires in arm A, not a vendor preview feature. */
const allowed = (line) => /"experimentalDecorators"\s*:\s*true/.test(line);

export function experimentalLines(files) {
  return files.flatMap((f) =>
    readFileSync(path.join(REPO, f), 'utf8')
      .split('\n')
      .map((line, i) => ({ file: f, line: i + 1, text: line.trim() }))
      .filter(({ text }) => EXPERIMENTAL.test(text) && !allowed(text)),
  );
}

describe('S-001 AC-3', () => {
  it('S-001 AC-3 no experimental flag, key or unstable_ API in either arm', () => {
    assert.deepEqual(experimentalLines(DIRS.flatMap(productionFiles)), []);
  });

  it('S-001 AC-3 the pattern catches each kind it forbids', () => {
    const samples = [
      'node --experimental-strip-types dist/main.js',
      "import { unstable_cache } from 'x';",
      '"experimentalFeatures": true',
      'experimentalHttp2: true',
      'experimental: { typedRoutes: true },',
      '"experimental": {',
    ];
    assert.deepEqual(samples.map((s) => EXPERIMENTAL.test(s)), samples.map(() => true));
  });
});
