// Each gate T0-010 builds (G-007 to G-010, G-013, G-014) fails on a bad fixture and passes on a good one.
// Every case copies the repository's own configuration into a throwaway folder and runs the command that the
// root package.json script runs, so the test checks the real settings and the real script, not copies of them.
// Run: node --test tests/scaffold/gates.test.mjs (after pnpm install).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { REQUIRED } from '../../tools/check-tsconfig.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BIN = {
  biome: 'node_modules/@biomejs/biome/bin/biome',
  tsc: 'node_modules/@typescript/native/bin/tsc',
  tsc6: 'node_modules/typescript/bin/tsc6',
  eslint: 'node_modules/eslint/bin/eslint.js',
  knip: 'node_modules/knip/bin/knip.js',
  jscpd: 'node_modules/jscpd/run-jscpd.js',
};

const SCRIPTS = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts;

function fromScript(name, tool) {
  const parts = (SCRIPTS[name] ?? '').split('&&').map((part) => part.trim().split(/\s+/));
  const found = parts.filter((words) => words[0] === tool).map((words) => words.slice(1));
  assert.ok(found.length > 0, `the ${name} script must run ${tool}: ${SCRIPTS[name]}`);
  return found;
}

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

function withWorkspace(files, copied, body, { modules = false } = {}) {
  const dir = workspace(files, copied);
  const link = join(dir, 'node_modules');
  if (modules) symlinkSync(join(ROOT, 'node_modules'), link, 'junction');
  try {
    body(dir);
  } finally {
    if (modules) unlinkSync(link);
    rmSync(dir, { recursive: true, force: true });
  }
}

function expand(glob) {
  const open = glob.indexOf('{');
  if (open === -1) return [glob];
  let depth = 0;
  let close = open;
  const cuts = [];
  for (let i = open; i < glob.length; i += 1) {
    if (glob[i] === '{') depth += 1;
    if (glob[i] === '}') depth -= 1;
    if (glob[i] === ',' && depth === 1) cuts.push(i);
    if (depth === 0) { close = i; break; }
  }
  const bounds = [open, ...cuts, close];
  const options = bounds.slice(0, -1).map((start, k) => glob.slice(start + 1, bounds[k + 1]));
  return options.flatMap((option) => expand(`${glob.slice(0, open)}${option}${glob.slice(close + 1)}`));
}

const strip = (globs, suffix) => new Set(globs.flatMap(expand).map((g) => {
  assert.ok(g.endsWith(suffix), `${g} should end with ${suffix}`);
  return g.slice(0, -suffix.length);
}));
const { strictZone } = await import(pathToFileURL(join(ROOT, 'tools/lint/eslint.strict.mjs')).href);
const ZONE = strip(strictZone, '/**/*.ts');
const ZONE_FILES = [...ZONE].map((dir) => `${dir.replaceAll('**', 'x')}/pay.ts`);
const OUTSIDE_FILES = ['packages/cart/pay.ts', 'apps/server/src/modules/catalogue/pay.ts', 'apps/server/src/health/pay.ts'];
const pathPattern = (rel) => rel.split('/').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\\\/]');

test('the strict zone is the same in ESLint, Biome and jscpd', () => {
  const biomeConfig = JSON.parse(readFileSync(join(ROOT, 'biome.json'), 'utf8'));
  const override = biomeConfig.overrides.find((o) => o.linter?.rules?.complexity?.noExcessiveCognitiveComplexity);
  const jscpdStrict = JSON.parse(readFileSync(join(ROOT, '.jscpd.strict.json'), 'utf8'));
  // ADR-0031: adding a path needs no ADR, removing one does, so these must stay in the zone.
  const adr0031 = ['packages/domain-et', 'packages/fiscal', 'packages/db', 'apps/server/src/**/outbox', 'apps/server/src/**/queues', 'apps/server/src/**/workers',
    ...['ledger', 'payments', 'stored-value', 'checkout', 'orders', 'inventory', 'invoicing', 'pricing', 'returns'].map((m) => `apps/server/src/modules/${m}`)];
  for (const dir of adr0031) assert.ok(ZONE.has(dir), `${dir} left the strict zone without a superseding ADR`);
  assert.deepEqual(strip(override.includes, '/**'), ZONE);
  assert.deepEqual(strip([jscpdStrict.pattern], '/**/*.ts'), ZONE);
});

test('the root scripts run the gate tools', () => {
  assert.deepEqual(fromScript('lint', 'biome'), [['ci']]);
  assert.deepEqual(fromScript('lint', 'pnpm'), [['lint:strict']]);
  assert.deepEqual(fromScript('lint', 'node'), [['tools/lint-names.mjs']]);
  assert.deepEqual(fromScript('lint:strict', 'eslint'), [['--max-warnings', '0']], 'a warning fails the strict zone');
  const general = JSON.parse(readFileSync(join(ROOT, '.jscpd.json'), 'utf8'));
  assert.deepEqual(new Set(expand(general.pattern).map((g) => g.split('/')[0])), new Set(['apps', 'packages', 'tools']));
  assert.deepEqual(fromScript('typecheck', 'turbo'), [['run', 'typecheck']]);
  // the browser tests and the root Playwright config belong to no package, so turbo does not reach them (T0-148)
  assert.deepEqual(fromScript('typecheck', 'tsc'), [['-p', 'tests/e2e']]);
  // one root Vitest config runs every package's tests (ADR-0032); tests/test-stack/pnpm-test.test.mjs checks the rest
  assert.deepEqual(fromScript('test', 'node'), [['tools/test/run-tests.mjs']]);
  // the same limit as pnpm test: a busy machine is no failure (FD-018)
  assert.deepEqual(fromScript('test:coverage', 'vitest'), [['run', '--coverage', '--testTimeout=20000']]);
});

test('T0-148: the browser tests and the Playwright config are type-checked with the strict flags', () => {
  const { code, out } = run('tsc', ['-p', 'tests/e2e', '--showConfig'], ROOT);
  assert.equal(code, 0, out);
  const { files, compilerOptions } = JSON.parse(out);

  const onDisk = globSync('tests/e2e/**/*.ts', { cwd: ROOT }).map((rel) => join(ROOT, rel));
  assert.deepEqual(files.map((rel) => join(ROOT, 'tests/e2e', rel)).sort(), [...onDisk, join(ROOT, 'playwright.config.ts')].sort());
  for (const [flag, value] of Object.entries(REQUIRED)) assert.equal(compilerOptions[flag], value, flag);
});

const BIOME = ['biome.json', 'tools/lint/biome.naming.json'];
const biome = (dir) => run('biome', [...fromScript('lint', 'biome')[0], '--colors=off'], dir);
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

test('G-007/G-008: a component import keeps its PascalCase name, and userID still fails as an import', () => {
  const card = 'export default function OrderCard(): string {\n  return "";\n}\n'.replaceAll('"', "'");
  const use = (name) => `import ${name} from './order-card';\n\nexport const shown = ${name}();\n`;
  withWorkspace({ 'packages/cart/src/order-card.ts': card, 'packages/cart/src/shown.ts': use('OrderCard') }, BIOME, (dir) => {
    const r = biome(dir);
    assert.equal(r.code, 0, r.out);
  });
  withWorkspace({ 'packages/cart/src/order-card.ts': card, 'packages/cart/src/shown.ts': use('userID') }, BIOME, (dir) => {
    const r = biome(dir);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /useNamingConvention/);
  });
});

test('G-008: the storefront fails on a conditional hook, an effect that misses a dependency and a list keyed by its index', () => {
  const body = (hooks, list = '{seen}') => `import { useEffect, useState } from 'react';

export default function OrderCard({ on, id }: { on: boolean; id: string }) {
  const [seen, setSeen] = useState(on ? id : '');
  ${hooks}
  return <p>${list}</p>;
}
`;
  const cases = [
    ['useEffect(() => setSeen(id), [id]);', null],
    ['if (on) useEffect(() => setSeen(id), [id]);', /useHookAtTopLevel/],
    ['useEffect(() => setSeen(id), []);', /useExhaustiveDependencies/],
    ['useEffect(() => setSeen(id), [id]);', /noArrayIndexKey/, '{[...seen].map((letter, i) => <b key={i}>{letter}</b>)}'],
  ];
  for (const [hooks, finding, list] of cases) {
    withWorkspace({ 'apps/storefront/components/order-card.tsx': body(hooks, list) }, [...BIOME, 'apps/storefront/biome.json'], (dir) => {
      const r = biome(dir);
      if (finding) assert.match(r.out, finding);
      assert.equal(r.code === 0, finding === null, r.out);
    });
  }
});

test('G-007/G-008: a snake_case property fails', () => {
  withWorkspace({ 'packages/cart/src/line.ts': 'export const line = { unit_price: 1 };\n' }, BIOME, (dir) => {
    const r = biome(dir);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /useNamingConvention/);
  });
});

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

test('G-008: complexity 13 passes outside the strict zone and fails in every strict-zone path', () => {
  withWorkspace(Object.fromEntries(OUTSIDE_FILES.map((rel) => [rel, complexity13])), BIOME, (dir) => {
    const r = biome(dir);
    assert.equal(r.code, 0, r.out);
  });
  withWorkspace(Object.fromEntries(ZONE_FILES.map((rel) => [rel, complexity13])), BIOME, (dir) => {
    const r = biome(dir);
    assert.notEqual(r.code, 0);
    for (const rel of ZONE_FILES) {
      assert.match(r.out, new RegExp(`${pathPattern(rel)}:\\d+:\\d+ lint/complexity/noExcessiveCognitiveComplexity`), rel);
    }
  });
});

const flat = (n) => `export function grade(a: number): number {\n  let s = 0;\n${Array.from({ length: n }, (_, i) => `  s += a > ${i} ? ${i} : 0;`).join('\n')}\n  return s;\n}\n`;

test('G-008: the complexity limit is 15 outside the strict zone and 10 inside it', () => {
  withWorkspace({ 'packages/cart/src/a.ts': flat(15), 'packages/domain-et/src/a.ts': flat(10) }, BIOME, (dir) => {
    const r = biome(dir);
    assert.equal(r.code, 0, r.out);
  });
  for (const rel of ['packages/cart/src/a.ts', 'packages/domain-et/src/a.ts']) {
    withWorkspace({ [rel]: flat(rel.includes('domain-et') ? 11 : 16) }, BIOME, (dir) => {
      const r = biome(dir);
      assert.notEqual(r.code, 0);
      assert.match(r.out, /noExcessiveCognitiveComplexity/, rel);
    });
  }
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

const pkgJson = (name) => ({ [`packages/${name}/package.json`]: JSON.stringify({ name, private: true, type: 'module' }) });
// ESLint fixtures have no node_modules, so they drop the base's Node.js types; the G-009 fixture keeps them.
const TSCONFIG = JSON.stringify({ extends: '../config-ts/base.json', compilerOptions: { types: [] }, include: ['src'] });

test('G-009: tsc is TypeScript 7, and the typescript package left for lint tools is the TypeScript 6 API (ADR-0045)', () => {
  assert.match(run('tsc', ['--version'], ROOT).out, /^Version 7\./);
  const windows = process.platform === 'win32';
  const shim = spawnSync(join(ROOT, 'node_modules/.bin', windows ? 'tsc.cmd' : 'tsc'), ['--version'], { encoding: 'utf8', shell: windows });
  assert.match(shim.stdout, /^Version 7\./, `${shim.stdout}${shim.stderr}`);
  const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).devDependencies;
  assert.match(manifest['@typescript/native'], /^npm:typescript@7\.\d+\.\d+$/);
  assert.match(manifest.typescript, /^npm:@typescript\/typescript6@6\.\d+\.\d+$/);
});

test('G-009: the strict flag set accepts clean code and rejects an implicit any and an unchecked index', () => {
  const tsconfig = JSON.stringify({ extends: '../config-ts/base.json', include: ['src'] });
  const files = (code) => ({ ...pkgJson('cart'), 'packages/cart/tsconfig.json': tsconfig, 'packages/cart/src/index.ts': code });
  const copied = ['packages/config-ts/base.json'];
  const clean = `${fine}export const home = process.env.HOME;\n`;
  withWorkspace(files(clean), copied, (dir) => {
    const r = run('tsc', ['-p', 'packages/cart'], dir);
    assert.equal(r.code, 0, r.out);
  }, { modules: true });
  const bad = 'export function first(xs: number[]) { const x: number = xs[0]; return x; }\nexport const f = (y) => y;\n';
  withWorkspace(files(bad), copied, (dir) => {
    const r = run('tsc', ['-p', 'packages/cart'], dir);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /TS7006/, 'implicit any');
    assert.match(r.out, /TS2322/, 'unchecked index access gives number | undefined');
    const codes = (out) => [...out.matchAll(/error (TS\d+)/g)].map((m) => m[1]).sort();
    assert.deepEqual(codes(run('tsc6', ['-p', 'packages/cart'], dir).out), codes(r.out));
  }, { modules: true });
});

const ESLINT_CONFIG = `import { strict } from ${JSON.stringify(pathToFileURL(join(ROOT, 'tools/lint/eslint.strict.mjs')).href)};
export default strict(import.meta.dirname);
`;
const eslint = (dir) => run('eslint', [...fromScript('lint:strict', 'eslint')[0], '--format', 'json'], dir);
function eslintRules(dir, out) {
  const results = JSON.parse(out.slice(out.indexOf('[')));
  const errors = (r) => r.messages.filter((m) => m.severity === 2).map((m) => m.ruleId);
  return new Map(results.map((r) => [r.filePath.slice(dir.length + 1).replaceAll('\\', '/'), new Set(errors(r))]));
}
const roots = (rels) => [...new Set(rels.map((rel) => rel.split('/').slice(0, 2).join('/')))];
function zonePackages(rels) {
  return Object.fromEntries(roots(rels).flatMap((root) => {
    const depth = root.split('/').length;
    return [
      [`${root}/package.json`, JSON.stringify({ name: root.replace('/', '-'), private: true, type: 'module' })],
      [`${root}/tsconfig.json`, JSON.stringify({ extends: `${'../'.repeat(depth)}packages/config-ts/base.json`, compilerOptions: { types: [] } })],
    ];
  }));
}
const floating = 'declare function charge(): Promise<number>;\nexport function pay(): void {\n  charge();\n}\n';

test('G-010: a floating promise fails in every strict-zone path and is not linted outside the zone', () => {
  const files = { 'eslint.config.mjs': ESLINT_CONFIG, ...zonePackages([...ZONE_FILES, ...OUTSIDE_FILES]) };
  for (const rel of [...ZONE_FILES, ...OUTSIDE_FILES]) files[rel] = floating;
  withWorkspace(files, ['packages/config-ts/base.json'], (dir) => {
    const r = eslint(dir);
    assert.notEqual(r.code, 0);
    const rules = eslintRules(dir, r.out);
    for (const rel of ZONE_FILES) assert.ok(rules.get(rel)?.has('@typescript-eslint/no-floating-promises'), `${rel}: ${r.out.slice(0, 400)}`);
    for (const rel of OUTSIDE_FILES) assert.equal(rules.get(rel)?.size ?? 0, 0, `${rel} is outside the zone`);
  });
});

// One file per rule ADR-0031 calls non-negotiable, each breaking only that rule.
const RULE_FIXTURES = {
  'void.ts': ['@typescript-eslint/no-floating-promises', 'declare function charge(): Promise<number>;\nexport function pay(): void {\n  void charge();\n}\n'],
  'misused.ts': ['@typescript-eslint/no-misused-promises', 'export const kept = [1].filter(async () => true);\n'],
  'thenable.ts': ['@typescript-eslint/await-thenable', 'export async function total(): Promise<number> {\n  return await 1;\n}\n'],
  'switch.ts': ['@typescript-eslint/switch-exhaustiveness-check', "export function label(s: 'paid' | 'refunded'): string {\n  switch (s) {\n    case 'paid':\n      return 'P';\n  }\n  return '';\n}\n"],
  'condition.ts': ['@typescript-eslint/no-unnecessary-condition', 'export function f(n: number): number {\n  if (n ?? 0) {\n    return 1;\n  }\n  return 0;\n}\n'],
  'directive.ts': [null, '// eslint-disable-next-line @typescript-eslint/no-floating-promises\nexport const one = 1;\n'],
  'any.ts': ['@typescript-eslint/no-unsafe-member-access', 'declare const raw: unknown;\nexport const amount: unknown = (raw as any).amount;\n'],
};

test('G-010: each non-negotiable rule fails its own fixture in the zone', () => {
  const files = { 'eslint.config.mjs': ESLINT_CONFIG, ...zonePackages(['packages/domain-et/x']) };
  for (const [name, [, code]] of Object.entries(RULE_FIXTURES)) files[`packages/domain-et/src/${name}`] = code;
  withWorkspace(files, ['packages/config-ts/base.json'], (dir) => {
    const r = eslint(dir);
    assert.notEqual(r.code, 0);
    const rules = eslintRules(dir, r.out);
    for (const [name, [rule]] of Object.entries(RULE_FIXTURES)) {
      assert.ok(rules.get(`packages/domain-et/src/${name}`)?.has(rule), `${name} should fail ${rule}: ${[...(rules.get(`packages/domain-et/src/${name}`) ?? [])]}`);
    }
  });
});

const KNIP = ['knip.jsonc'];
const knipFiles = (index, extra = {}) => ({
  'package.json': JSON.stringify({ name: 'root', private: true, type: 'module' }),
  'pnpm-workspace.yaml': 'packages:\n  - packages/*\n',
  'packages/cart/package.json': JSON.stringify({ name: 'cart', private: true, type: 'module', main: './src/index.ts' }),
  'packages/cart/src/index.ts': index,
  'packages/cart/src/used.ts': 'export const used = 1;\n',
  ...extra,
});

const knip = (dir) => run('knip', [...fromScript('knip', 'knip')[0], '--no-progress'], dir);

test('G-013: Knip passes a clean project', () => {
  withWorkspace(knipFiles("import { used } from './used.ts';\nconsole.log(used);\n"), KNIP, (dir) => {
    const r = knip(dir);
    assert.equal(r.code, 0, r.out);
  });
});

test('G-013: an unused export, an unused file and an unlisted import fail', () => {
  const index = "import { used } from './used.ts';\nimport leftPad from 'left-pad';\nconsole.log(used, leftPad);\n";
  const extra = {
    'packages/cart/src/used.ts': 'export const used = 1;\nexport const spare = 2;\n',
    'packages/cart/src/orphan.ts': 'export const o = 1;\n',
  };
  withWorkspace(knipFiles(index, extra), KNIP, (dir) => {
    const r = knip(dir);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /Unused files[\s\S]*orphan\.ts/);
    assert.match(r.out, /Unused exports[\s\S]*spare/);
    assert.match(r.out, /Unlisted dependencies[\s\S]*left-pad/);
  });
});

const block = Array.from({ length: 8 }, (_, i) => `  const v${i} = input * ${i + 2} + offset - ${i * 3};\n  out.push(v${i});`).join('\n');
const copy = (name) => `export function ${name}(input: number, offset: number): number[] {\n  const out: number[] = [];\n${block}\n  return out;\n}\n`;

const JSCPD = ['.jscpd.json', '.jscpd.strict.json'];
const [jscpdGeneral, jscpdStrict] = fromScript('jscpd', 'jscpd');
const jscpd = (dir, args) => run('jscpd', ['--no-tips', ...args], dir);

test('G-014: distinct files pass and a copied block over the minimum size fails', () => {
  const files = { 'packages/cart/src/a.ts': copy('first'), 'packages/cart/src/b.ts': fine };
  withWorkspace(files, JSCPD, (dir) => {
    const r = jscpd(dir, jscpdGeneral);
    assert.equal(r.code, 0, r.out);
  });
  withWorkspace({ ...files, 'packages/cart/src/b.ts': copy('second') }, JSCPD, (dir) => {
    assert.notEqual(jscpd(dir, jscpdGeneral).code, 0);
  });
});

const filler = (n) => Array.from({ length: n }, (_, i) => `export const k${i} = ${i} * 7 + ${i};`).join('\n');
const shared = (n) => ({ 'packages/domain-et/src/a.ts': `${copy('first')}${filler(n)}\n`, 'packages/domain-et/src/b.ts': copy('second') });

test('G-014: the repository threshold is 3 per cent and the strict-zone threshold 1 per cent, on both sides', () => {
  for (const [n, args, passes] of [[900, jscpdGeneral, true], [450, jscpdGeneral, false], [2500, jscpdStrict, true], [1500, jscpdStrict, false]]) {
    withWorkspace(shared(n), JSCPD, (dir) => {
      const r = jscpd(dir, args);
      assert.equal(r.code === 0, passes, `${n} filler lines with ${args.join(' ') || 'the repository config'}: ${r.out.slice(-300)}`);
    });
  }
});

test('G-014: the strict-zone threshold covers every strict-zone path and nothing outside the zone', () => {
  const files = Object.fromEntries([...ZONE_FILES, ...OUTSIDE_FILES].map((rel, i) => [rel, copy(`f${i}`)]));
  withWorkspace(files, JSCPD, (dir) => {
    const r = jscpd(dir, jscpdStrict);
    assert.notEqual(r.code, 0);
    for (const rel of ZONE_FILES) assert.match(r.out, new RegExp(pathPattern(rel)), rel);
    for (const rel of OUTSIDE_FILES) assert.doesNotMatch(r.out, new RegExp(pathPattern(rel)), `${rel} is outside the zone`);
  });
});
