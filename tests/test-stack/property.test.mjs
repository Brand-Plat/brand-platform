// G-030 (ADR-0032 Decision 5): a fast-check property run through the test-support setup catches a wrong money
// allocation and prints the seed that replays it. The allocation rule is docs/ethiopia/MONEY_AND_ROUNDING.md's
// largest-remainder split, as tests/money/money.test.mjs implements it.
// Run: node --test tests/test-stack/property.test.mjs (after pnpm install).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
// The test-support package's own dependencies, so the fixture uses the fast-check and Vitest it ships with.
const MODULES = join(ROOT, 'packages/test-support/node_modules');
const SETUP = join(ROOT, 'packages/test-support/src/setup.ts');
const PACKAGES = ['fast-check', 'vitest'];

const CORRECT = `export function allocate(discount: bigint, weights: readonly bigint[]): bigint[] {
  const total = weights.reduce((a, b) => a + b, 0n);
  const shares = weights.map((w) => (discount * w) / total);
  let left = discount - shares.reduce((a, b) => a + b, 0n);
  const order = weights.map((w, i) => ({ i, r: (discount * w) % total })).sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  for (let k = 0; left > 0n; k += 1, left -= 1n) {
    const at = order[k]!.i;
    shares[at] = shares[at]! + 1n;
  }
  return shares;
}
`;
// Floors every share and drops the remainder: the santim left over are lost.
const WRONG = `export function allocate(discount: bigint, weights: readonly bigint[]): bigint[] {
  const total = weights.reduce((a, b) => a + b, 0n);
  return weights.map((w) => (discount * w) / total);
}
`;
const PROPERTY = `import fc from 'fast-check';
import { expect, test } from 'vitest';
import { allocate } from './allocate.ts';

test('allocation sums exactly and each share is its floor or one more', () => {
  const input = fc.tuple(fc.array(fc.bigInt({ min: 1n, max: 500000n }), { minLength: 1, maxLength: 8 }), fc.bigInt({ min: 0n, max: 4000000n }));
  fc.assert(
    fc.property(input, ([weights, discount]) => {
      const total = weights.reduce((a, b) => a + b, 0n);
      const shares = allocate(discount, weights);
      expect(shares.reduce((a, b) => a + b, 0n)).toBe(discount);
      shares.forEach((share, i) => {
        const floor = (discount * weights[i]!) / total;
        expect(share === floor || share === floor + 1n).toBe(true);
      });
    }),
  );
});
`;

function run(allocate) {
  const dir = mkdtempSync(join(tmpdir(), 'property-'));
  const files = {
    'vitest.config.mjs': `export default { test: { setupFiles: [${JSON.stringify(pathToFileURL(SETUP).href)}] } };\n`,
    'packages/fixture/src/allocate.ts': allocate,
    'packages/fixture/src/allocate.test.ts': PROPERTY,
  };
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  // pnpm's links are relative, so each package is linked at its real path; a link to the folder would not resolve
  const links = PACKAGES.map((name) => join(dir, 'node_modules', name));
  mkdirSync(join(dir, 'node_modules'));
  for (const [i, name] of PACKAGES.entries()) symlinkSync(realpathSync(join(MODULES, name)), links[i], 'junction');
  try {
    const env = { ...process.env, CI: '1' };
    delete env.FC_PROFILE;
    delete env.FC_SEED;
    const r = spawnSync(process.execPath, [join(MODULES, 'vitest/vitest.mjs'), 'run'], { cwd: dir, encoding: 'utf8', env });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  } finally {
    for (const link of links) unlinkSync(link); // remove the links first, so the cleanup never reaches the real folders
    rmSync(dir, { recursive: true, force: true });
  }
}

test('G-030: a wrong money allocation fails a property test and prints its seed', () => {
  const good = run(CORRECT);
  assert.equal(good.code, 0, good.out);
  const bad = run(WRONG);
  assert.notEqual(bad.code, 0, bad.out);
  assert.match(bad.out, /Property failed after \d+ tests?/, bad.out);
  assert.match(bad.out, /seed: -?\d+/, 'the failure names the seed that replays it');
});
