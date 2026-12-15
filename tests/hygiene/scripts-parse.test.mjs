// Every tracked JavaScript module parses. A tool that cannot parse fails only when someone runs it, and a gate
// marked planned is not run, so a syntax error can sit unnoticed (tools/check-test-quality.mjs did, 2026-12).
// Run: node --test tests/hygiene/scripts-parse.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const tracked = execFileSync('git', ['ls-files', '-z', '--', '*.mjs', '*.js', '*.cjs'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);

const parses = (file) => spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });

test('every tracked script parses', () => {
  assert.ok(tracked.length > 0, 'git ls-files found no scripts');
  const broken = tracked.map((f) => [f, parses(f)]).filter(([, r]) => r.status !== 0);
  assert.deepEqual(broken.map(([f, r]) => `${f}: ${r.stderr.split('\n').find((l) => /Error/.test(l)) ?? r.stderr}`), []);
});

test('the check catches a duplicate declaration', () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'parse-')), 'dup.mjs');
  writeFileSync(file, 'const A = 1;\nconst A = 2;\n');
  assert.notEqual(parses(file).status, 0);
});
