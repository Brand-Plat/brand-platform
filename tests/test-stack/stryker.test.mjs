// ADR-0032 Decision 6: StrykerJS with its Vitest runner works under the Vitest major the repository uses. A fixture
// function with a deliberately weak test must leave at least one mutant alive in Stryker's JSON report. This is not
// part of `pnpm test` (Decision 10's budget); it runs as `pnpm test:stryker-fixture` and in its own CI step.
// Run: node --test tests/test-stack/stryker.test.mjs (after pnpm install).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const COPIED = ['stryker.fixture.config.mjs', 'vitest.config.mjs', 'tools/test/coverage-thresholds.mjs', 'tools/lint/eslint.strict.mjs'];
const version = (name) => JSON.parse(readFileSync(join(ROOT, 'node_modules', name, 'package.json'), 'utf8')).version;

// One free item from eleven on: the weak test below never reaches the bulk branch, so mutants there survive.
const LINE_TOTAL = `export function lineTotal(unitPrice: number, quantity: number): number {
  if (quantity > 10) {
    return unitPrice * (quantity - 1);
  }
  return unitPrice * quantity;
}
`;
const WEAK_TEST = `import { expect, test } from 'vitest';
import { lineTotal } from './line-total.ts';

test('two items cost twice the unit price', () => {
  expect(lineTotal(100, 2)).toBe(200);
});
`;

test('ADR-0032: Stryker with the Vitest runner reports a surviving mutant for the fixture function', () => {
  const dir = mkdtempSync(join(tmpdir(), 'stryker-'));
  for (const rel of COPIED) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    copyFileSync(join(ROOT, rel), join(dir, rel));
  }
  const files = {
    'package.json': JSON.stringify({ name: 'stryker-fixture', private: true, type: 'module' }),
    'packages/fixture/package.json': JSON.stringify({ name: 'fixture', private: true, type: 'module' }),
    'packages/fixture/src/line-total.ts': LINE_TOTAL,
    'packages/fixture/src/line-total.test.ts': WEAK_TEST,
  };
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  const link = join(dir, 'node_modules');
  symlinkSync(join(ROOT, 'node_modules'), link, 'junction');
  try {
    const bin = join(ROOT, 'node_modules/@stryker-mutator/core/bin/stryker.js');
    const r = spawnSync(process.execPath, [bin, 'run', 'stryker.fixture.config.mjs'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CI: '1' } });
    const out = `${r.stdout}${r.stderr}`;
    assert.equal(r.status, 0, out);
    const report = JSON.parse(readFileSync(join(dir, 'reports/mutation/mutation.json'), 'utf8'));
    const mutants = Object.values(report.files).flatMap((file) => file.mutants);
    const survived = mutants.filter((m) => m.status === 'Survived');
    const killed = mutants.filter((m) => m.status === 'Killed');
    assert.ok(killed.length > 0, `the weak test still kills some mutants, so the runner ran the tests: ${out}`);
    assert.ok(survived.length > 0, `a mutant in the untested branch survives: ${out}`);
    console.log(
      `Stryker ${version('@stryker-mutator/core')} with vitest-runner ${version('@stryker-mutator/vitest-runner')} on Vitest ${version('vitest')}: ` +
        `${mutants.length} mutants, ${killed.length} killed, ${survived.length} survived`,
    );
  } finally {
    unlinkSync(link); // remove the link itself first, so the cleanup never reaches the real folder
    rmSync(dir, { recursive: true, force: true });
  }
});
