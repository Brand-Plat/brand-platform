// Each gate T0-010 builds (G-007 to G-010, G-013, G-014) fails on a bad fixture and passes on a good one.
// Every case copies the repository's own configuration into a throwaway folder, so the test checks the real
// settings, not a copy of them. Run: node --test tests/scaffold/gates.test.mjs (after pnpm install).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BIN = {
  biome: 'node_modules/@biomejs/biome/bin/biome',
  tsc: 'node_modules/typescript/bin/tsc',
  eslint: 'node_modules/eslint/bin/eslint.js',
  knip: 'node_modules/knip/bin/knip.js',
  jscpd: 'node_modules/jscpd/run-jscpd.js',
};

function workspace(files, copied = []) {
  const dir = mkdtempSync(join(tmpdir(), 'gates-'));
  for (const rel of copied) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    copyFileSync(join(ROOT, rel), join(dir, rel));
  }
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  spawnSync('git', ['init', '-q'], { cwd: dir });
  return dir;
}

function run(tool, args, cwd) {
  const r = spawnSync(process.execPath, [join(ROOT, BIN[tool]), ...args], { cwd, encoding: 'utf8' });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

function withWorkspace(files, copied, body) {
  const dir = workspace(files, copied);
  try {
    body(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const BIOME = ['biome.json', 'tools/lint/biome.naming.json'];
const biome = (dir) => run('biome', ['ci', '--colors=off', '.'], dir);
const fine = "export const orderTotal = (lines: readonly number[]): number => lines.reduce((a, b) => a + b, 0);\n";

test('G-007/G-008: clean code passes Biome', () => {
  withWorkspace({ 'packages/cart/src/order-total.ts': fine }, BIOME, (dir) => {
    const r = biome(dir);
    assert.equal(r.code, 0, r.out);
  });
});

test('G-007/G-008: a PascalCase file name fails', () => {
  withWorkspace({ 'packages/cart/src/OrderTotal.ts': fine }, BIOME, (dir) => {
    const r = biome(dir);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /useFilenamingConvention/);
  });
});

test('G-007/G-008: a userID identifier fails', () => {
  withWorkspace({ 'packages/cart/src/user.ts': 'export const userID = 1;\n' }, BIOME, (dir) => {
    const r = biome(dir);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /useNamingConvention/);
  });
});

test('G-007/G-008: a snake_case property fails', () => {
  withWorkspace({ 'packages/cart/src/line.ts': 'export const line = { unit_price: 1 };\n' }, BIOME, (dir) => {
    const r = biome(dir);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /useNamingConvention/);
  });
});

// A function with cognitive complexity 13: under the general limit of 15, over the strict-zone limit of 10.
const complexity13 = `export function grade(a: number, b: number, c: number, d: number): number {
  let score = 0;
  if (a > 0) {
    if (b > 0) {
      if (c > 0) {
        if (d > 0 && a > d) {
          score = 4;
        } else {
          score = 3;
        }
      } else {
        score = 2;
      }
    }
  }
  return score;
}
`;

test('G-008: complexity 13 passes outside the strict zone and fails inside it', () => {
  withWorkspace({ 'packages/cart/src/grade.ts': complexity13 }, BIOME, (dir) => assert.equal(biome(dir).code, 0));
  withWorkspace({ 'packages/domain-et/src/grade.ts': complexity13 }, BIOME, (dir) => {
    const r = biome(dir);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /noExcessiveCognitiveComplexity/);
  });
});

test('G-008: a function over 50 lines fails', () => {
  const body = Array.from({ length: 52 }, (_, i) => `  total += ${i};`).join('\n');
  const long = `export function sum(): number {\n  let total = 0;\n${body}\n  return total;\n}\n`;
  withWorkspace({ 'packages/cart/src/sum.ts': long }, BIOME, (dir) => {
    const r = biome(dir);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /noExcessiveLinesPerFunction/);
  });
});

// Workspace packages are ES modules, so module "nodenext" treats their .ts files as ESM.
const pkgJson = (name) => ({ [`packages/${name}/package.json`]: JSON.stringify({ name, private: true, type: 'module' }) });
const TSCONFIG = JSON.stringify({
  extends: '../config-ts/base.json',
  compilerOptions: { types: [] },
  include: ['src'],
});

test('G-009: the strict flag set accepts clean code and rejects an implicit any and an unchecked index', () => {
  const files = (code) => ({ ...pkgJson('cart'), 'packages/cart/tsconfig.json': TSCONFIG, 'packages/cart/src/index.ts': code });
  const copied = ['packages/config-ts/base.json'];
  withWorkspace(files(fine), copied, (dir) => {
    const r = run('tsc', ['-p', 'packages/cart'], dir);
    assert.equal(r.code, 0, r.out);
  });
  const bad = 'export function first(xs: number[]) { const x: number = xs[0]; return x; }\nexport const f = (y) => y;\n';
  withWorkspace(files(bad), copied, (dir) => {
    const r = run('tsc', ['-p', 'packages/cart'], dir);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /TS7006/, 'implicit any');
    assert.match(r.out, /TS2322/, 'unchecked index access gives number | undefined');
  });
});

const ESLINT_CONFIG = `import { strict } from ${JSON.stringify(pathToFileURL(join(ROOT, 'tools/lint/eslint.strict.mjs')).href)};
export default strict(import.meta.dirname);
`;
const unsafe = `declare function charge(): Promise<number>;
declare const raw: unknown;
export function pay(): void {
  charge();
}
export const handlers = [1].map(async () => 1).filter(async () => true);
export const amount = (raw as any).amount;
`;

test('G-010: a floating promise, a misused promise and an any cast fail inside the zone only', () => {
  const pkg = (name) => ({ ...pkgJson(name), [`packages/${name}/tsconfig.json`]: TSCONFIG, [`packages/${name}/src/pay.ts`]: unsafe });
  const files = { 'eslint.config.mjs': ESLINT_CONFIG, ...pkg('domain-et'), ...pkg('cart') };
  withWorkspace(files, ['packages/config-ts/base.json'], (dir) => {
    const r = run('eslint', ['.'], dir);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /no-floating-promises/);
    assert.match(r.out, /no-misused-promises/);
    assert.match(r.out, /no-unsafe-member-access|no-explicit-any/);
    assert.doesNotMatch(r.out, /packages[\\/]cart/, 'code outside the zone is not linted');
  });
});

// The fixture is a pnpm workspace with one package, read through the repository's own knip.jsonc.
const KNIP = ['knip.jsonc'];
const knipFiles = (index, extra = {}) => ({
  'package.json': JSON.stringify({ name: 'root', private: true, type: 'module' }),
  'pnpm-workspace.yaml': 'packages:\n  - packages/*\n',
  'packages/cart/package.json': JSON.stringify({ name: 'cart', private: true, type: 'module', main: 'src/index.ts' }),
  'packages/cart/src/index.ts': index,
  'packages/cart/src/used.ts': 'export const used = 1;\n',
  ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [`packages/cart/${k}`, v])),
});

test('G-013: Knip passes a clean project', () => {
  withWorkspace(knipFiles("import { used } from './used.ts';\nconsole.log(used);\n"), KNIP, (dir) => {
    const r = run('knip', ['--no-progress'], dir);
    assert.equal(r.code, 0, r.out);
  });
});

test('G-013: an unused export, an unused file and an unlisted import fail', () => {
  const index = "import { used } from './used.ts';\nimport leftPad from 'left-pad';\nconsole.log(used, leftPad);\n";
  const extra = { 'src/used.ts': 'export const used = 1;\nexport const spare = 2;\n', 'src/orphan.ts': 'export const o = 1;\n' };
  withWorkspace(knipFiles(index, extra), KNIP, (dir) => {
    const r = run('knip', ['--no-progress'], dir);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /Unused files[\s\S]*orphan\.ts/);
    assert.match(r.out, /Unused exports[\s\S]*spare/);
    assert.match(r.out, /Unlisted dependencies[\s\S]*left-pad/);
  });
});

const block = Array.from({ length: 8 }, (_, i) => `  const v${i} = input * ${i + 2} + offset - ${i * 3};\n  out.push(v${i});`).join('\n');
const copy = (name) => `export function ${name}(input: number, offset: number): number[] {\n  const out: number[] = [];\n${block}\n  return out;\n}\n`;

const JSCPD = ['.jscpd.json', '.jscpd.strict.json'];
const jscpd = (dir, config) => run('jscpd', ['--no-tips', '--config', config], dir);

test('G-014: distinct files pass and a copied block over the minimum size fails', () => {
  const files = { 'packages/cart/src/a.ts': copy('first'), 'packages/cart/src/b.ts': fine };
  withWorkspace(files, JSCPD, (dir) => {
    const r = jscpd(dir, '.jscpd.json');
    assert.equal(r.code, 0, r.out);
  });
  withWorkspace({ ...files, 'packages/cart/src/b.ts': copy('second') }, JSCPD, (dir) => {
    assert.notEqual(jscpd(dir, '.jscpd.json').code, 0);
  });
});

// About 2 per cent duplicated lines: under the repository threshold of 3, over the strict-zone threshold of 1.
const filler = Array.from({ length: 900 }, (_, i) => `export const k${i} = ${i} * 7 + ${i};`).join('\n');

test('G-014: two per cent duplication passes the repository threshold and fails the strict-zone one', () => {
  const zone = { 'packages/domain-et/src/a.ts': `${copy('first')}${filler}\n`, 'packages/domain-et/src/b.ts': copy('second') };
  withWorkspace(zone, JSCPD, (dir) => {
    const general = jscpd(dir, '.jscpd.json');
    assert.equal(general.code, 0, general.out);
    assert.notEqual(jscpd(dir, '.jscpd.strict.json').code, 0);
  });
});
