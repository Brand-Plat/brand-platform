// G-034 (ADR-0032 Decision 7): a strict-zone file whose tests no longer reach its floor fails `pnpm test:coverage`.
// The case copies the repository's root Vitest config and floor file into a throwaway workspace and runs the command
// the root test:coverage script runs, so it checks the real settings and the real script.
// Run: node --test tests/test-stack/coverage.test.mjs (after pnpm install).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPTS = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts;
const COPIED = ['package.json', 'vitest.config.mjs', 'tools/test/coverage-thresholds.mjs', 'tools/lint/eslint.strict.mjs'];

// A strict-zone function with one branch; each of the two tests covers one side of it.
const SPLIT = `export function split(total: number, parts: number): number[] {
  if (parts <= 0) {
    throw new RangeError('parts must be positive');
  }
  const base = Math.floor(total / parts);
  return Array.from({ length: parts }, (_, i) => (i < total % parts ? base + 1 : base));
}
`;
const BOTH = `import { expect, test } from 'vitest';
import { split } from './split.ts';

test('splits the remainder over the first parts', () => {
  expect(split(10, 3)).toEqual([4, 3, 3]);
});

test('refuses zero parts', () => {
  expect(() => split(10, 0)).toThrow(RangeError);
});
`;
const ONE = BOTH.slice(0, BOTH.indexOf("\ntest('refuses"));

function withWorkspace(tests, body) {
  const dir = mkdtempSync(join(tmpdir(), 'coverage-'));
  for (const rel of COPIED) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    copyFileSync(join(ROOT, rel), join(dir, rel));
  }
  const files = {
    'packages/domain-et/package.json': JSON.stringify({ name: 'domain-et', private: true, type: 'module' }),
    'packages/domain-et/src/split.ts': SPLIT,
    'packages/domain-et/src/split.test.ts': tests,
  };
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  const link = join(dir, 'node_modules');
  symlinkSync(join(ROOT, 'node_modules'), link, 'junction');
  try {
    body(dir);
  } finally {
    unlinkSync(link); // remove the link itself first, so the cleanup never reaches the real folder
    rmSync(dir, { recursive: true, force: true });
  }
}

// The arguments the root test:coverage script gives vitest; a script that no longer runs vitest fails here.
function coverageArgs() {
  const words = (SCRIPTS['test:coverage'] ?? '').trim().split(/\s+/);
  assert.equal(words[0], 'vitest', `test:coverage must run vitest: ${SCRIPTS['test:coverage']}`);
  return words.slice(1);
}

const vitest = (dir) => {
  const r = spawnSync(process.execPath, [join(ROOT, 'node_modules/vitest/vitest.mjs'), ...coverageArgs()], { cwd: dir, encoding: 'utf8', env: { ...process.env, CI: '1' } });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
};

test('G-034: removing a strict-zone test drops coverage below its floor and fails', () => {
  withWorkspace(BOTH, (dir) => {
    const r = vitest(dir);
    assert.equal(r.code, 0, r.out);
  });
  withWorkspace(ONE, (dir) => {
    const r = vitest(dir);
    assert.notEqual(r.code, 0, r.out);
    assert.match(r.out, /Coverage for (lines|branches) \([\d.]+%\) does not meet "packages\/domain-et\/\*\*\/\*\.ts" threshold \((95|90)%\)/, r.out);
  });
});
