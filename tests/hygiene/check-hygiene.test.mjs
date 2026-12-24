import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { checkChanceAbsence, checkCommentSources, checkComments, extractComments, run } from '../../tools/check-hygiene.mjs';

// one file per task (factory/decisions/FD-013.md)
const TASKS = { 'docs/product/tasks/T0-041.yaml': 'id: T0-041\ntitle: Inventory\n', 'docs/product/tasks/T0-019.yaml': 'id: T0-019\ntitle: Supply\n' };
const REGISTER_HEAD = '# Register\n<!-- register:start -->\n| Package | Tier | Licence | Maintainers | Why | Task | Status |\n|---|---|---|---|---|---|---|\n';
const REGISTER_TAIL = '<!-- register:end -->\n';

function repo(files) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'hygiene-'));
  const all = { ...TASKS, ...files };
  for (const [rel, content] of Object.entries(all)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
  }
  return root;
}

function rules(root, options) {
  const { problems } = run(root, options ?? { staged: false, files: [] });
  return problems.map((p) => `${p.rule}`);
}

function commentRules(source, ext = 'js', ids = new Set(['T0-041'])) {
  return checkComments('x.ts', extractComments(source, ext), ids).map((p) => p.rule);
}

test('unfinished-work markers need an existing task id', () => {
  assert.deepEqual(commentRules('// TODO(T0-041): handle expiry\n'), []);
  assert.deepEqual(commentRules('// TODO handle expiry\n'), ['todo-without-task']);
  assert.deepEqual(commentRules('// FIXME: broken\n'), ['todo-without-task']);
  assert.deepEqual(commentRules('/* HACK(T0-999): later */\n'), ['todo-without-task']);
  assert.deepEqual(commentRules('# XXX later\n', 'hash'), ['todo-without-task']);
  assert.deepEqual(commentRules('-- TODO(T0-041): index\n', 'sql'), []);
});

test('a marker inside a string literal is not a comment', () => {
  assert.deepEqual(commentRules('const label = "TODO later";\nconst url = "http://x.test/";\n'), []);
});

test('commented-out code is rejected, prose is not', () => {
  assert.deepEqual(commentRules('// const total = add(a, b);\n'), ['commented-out-code']);
  assert.deepEqual(commentRules('// return result;\n'), ['commented-out-code']);
  assert.deepEqual(commentRules('// await queue.add(job)\n'), ['commented-out-code']);
  assert.deepEqual(commentRules('//   }\n'), ['commented-out-code']);
  assert.deepEqual(commentRules('// The total is the sum of the lines, rounded once.\n'), []);
  assert.deepEqual(commentRules('// Reservations expire after the configured ttl (see ADR-0038).\n'), []);
  assert.deepEqual(commentRules('/**\n * @example\n * const x = add(1, 2);\n */\n'), []);
});

test('suppression comments need reasons and blanket ones are banned', () => {
  assert.deepEqual(commentRules('// @ts-ignore\n'), ['suppression']);
  assert.deepEqual(commentRules('// @ts-nocheck\n'), ['suppression']);
  assert.deepEqual(commentRules('// @ts-expect-error\n'), ['suppression']);
  assert.deepEqual(commentRules('// @ts-expect-error: provider type is wrong upstream\n'), []);
  assert.deepEqual(commentRules('/* eslint-disable */\n'), ['suppression', 'suppression']);
  assert.deepEqual(commentRules('// eslint-disable-next-line no-console\n'), ['suppression']);
  assert.deepEqual(commentRules('// eslint-disable-next-line no-console -- logger bootstrap before DI\n'), []);
  assert.deepEqual(commentRules('// biome-ignore lint/suspicious/noExplicitAny: webhook payload is validated next line\n'), []);
  assert.deepEqual(commentRules('// biome-ignore lint/suspicious/noExplicitAny\n'), ['suppression']);
});

test('comments in a clean file pass the whole run', () => {
  const root = repo({ 'tools/a.mjs': '// Adds two numbers.\nexport const add = (a, b) => a + b;\n' });
  try { assert.deepEqual(rules(root), []); } finally { rmSync(root, { recursive: true }); }
});

test('a task that is not in the task files fails', () => {
  const root = repo({ 'tools/a.mjs': '// TODO(T0-777): later\n' });
  try { assert.deepEqual(rules(root), ['todo-without-task']); } finally { rmSync(root, { recursive: true }); }
});

test('fixtures directories are not scanned', () => {
  const root = repo({ 'tests/fixtures/bad.ts': '// TODO nothing\n' });
  try { assert.deepEqual(rules(root), []); } finally { rmSync(root, { recursive: true }); }
});

test('staged mode checks only the named files', () => {
  const root = repo({ 'tools/bad.mjs': '// TODO later\n', 'tools/good.mjs': '// fine\n' });
  try {
    assert.deepEqual(rules(root, { staged: false, files: ['tools/good.mjs'] }), []);
    assert.deepEqual(rules(root, { staged: false, files: ['tools/bad.mjs'] }), ['todo-without-task']);
  } finally { rmSync(root, { recursive: true }); }
});

const manifest = (extra = {}) => JSON.stringify({ name: '@app/server', version: '0.0.0', dependencies: { zod: '4.1.0' }, devDependencies: { vitest: '5.1.1' }, ...extra }, null, 2);
const register = (rows) => REGISTER_HEAD + rows + REGISTER_TAIL;
const row = (name, status = 'approved') => `| ${name} | 1 | MIT | 3, 2026-11-01 | not trivial | T0-019 | ${status} |\n`;

test('an import that no manifest declares fails', () => {
  const root = repo({
    'apps/server/package.json': manifest(),
    'apps/server/src/a.ts': "import { z } from 'zod';\nimport left from 'left-pad';\nimport fs from 'node:fs';\nimport b from './b';\n",
    'docs/architecture/DEPENDENCY_REGISTER.md': register(row('zod')),
  });
  try {
    const { problems } = run(root);
    assert.deepEqual(problems.map((p) => `${p.rule}:${p.message.split(' ')[0]}`), ['undeclared-import:left-pad']);
  } finally { rmSync(root, { recursive: true }); }
});

test('production source may not import a devDependency, tests may', () => {
  const root = repo({
    'apps/server/package.json': manifest(),
    'apps/server/src/a.ts': "import { describe } from 'vitest';\nimport type { Foo } from 'vitest';\n",
    'apps/server/src/a.test.ts': "import { describe } from 'vitest';\n",
    'docs/architecture/DEPENDENCY_REGISTER.md': register(row('zod')),
  });
  try {
    const { problems } = run(root);
    assert.deepEqual(problems.map((p) => `${p.rule}@${p.file}:${p.line}`), ['dev-dependency-in-src@apps/server/src/a.ts:1']);
  } finally { rmSync(root, { recursive: true }); }
});

test('versions must be exact and from the registry', () => {
  const root = repo({
    'packages/db/package.json': JSON.stringify({ name: '@pkg/db', dependencies: { kysely: '^0.28.0', pg: '8.13.1', evil: 'github:someone/evil', other: 'https://x.test/a.tgz', local: 'workspace:*' } }),
    'docs/architecture/DEPENDENCY_REGISTER.md': register(row('kysely') + row('pg') + row('evil') + row('other')),
  });
  try {
    const found = rules(root).sort();
    assert.deepEqual(found, ['exact-version', 'exotic-source', 'exotic-source']);
  } finally { rmSync(root, { recursive: true }); }
});

test('the dependency register must match the manifests', () => {
  const root = repo({
    'apps/server/package.json': manifest({ dependencies: { zod: '4.1.0', pg: '8.13.1' } }),
    'docs/architecture/DEPENDENCY_REGISTER.md': register(row('zod') + row('ghost')),
  });
  try {
    const { problems } = run(root);
    assert.deepEqual(problems.map((p) => `${p.rule}:${p.message.split(' ')[0]}`).sort(), ['register-missing:pg', 'register-stale:ghost']);
  } finally { rmSync(root, { recursive: true }); }
});

test('a package marked review may not be used in packages or the server', () => {
  const root = repo({
    'apps/server/package.json': manifest(),
    'docs/architecture/DEPENDENCY_REGISTER.md': register(row('zod', 'review')),
  });
  try { assert.deepEqual(rules(root), ['register-review']); } finally { rmSync(root, { recursive: true }); }
});

test('a missing register fails when a runtime dependency exists', () => {
  const root = repo({ 'apps/server/package.json': manifest() });
  try { assert.deepEqual(rules(root), ['register-missing']); } finally { rmSync(root, { recursive: true }); }
});

test('devEngines pins in the root package.json join the comparison', () => {
  const devEngines = (node, pnpm) => ({
    runtime: { name: 'node', version: node, onFail: 'download' },
    packageManager: { name: 'pnpm', version: pnpm, onFail: 'download' },
  });
  const ok = repo({
    'package.json': JSON.stringify({ name: 'root', devEngines: devEngines('26.15.0', '12.29.0') }),
    '.github/workflows/ci.yml': 'jobs:\n  a:\n    steps:\n      - uses: actions/setup-node@v7\n        with:\n          node-version-file: package.json\n',
  });
  const drift = repo({
    'package.json': JSON.stringify({ name: 'root', devEngines: devEngines('26.15.0', '12.29.0'), packageManager: 'pnpm@12.28.0' }),
    '.github/workflows/ci.yml': 'jobs:\n  a:\n    steps:\n      - uses: actions/setup-node@v7\n        with:\n          node-version: 22\n',
  });
  try {
    assert.deepEqual(rules(ok), []);
    const messages = run(drift).problems.map((p) => p.message).join('\n');
    assert.match(messages, /26 in package\.json devEngines\.runtime/);
    assert.match(messages, /22 in \.github\/workflows\/ci\.yml/);
    assert.match(messages, /12\.29\.0 in package\.json devEngines\.packageManager/);
  } finally { rmSync(ok, { recursive: true }); rmSync(drift, { recursive: true }); }
});

test('with devEngines, its pins are exact and no other file pins a version', () => {
  const engines = (node, pnpm) => ({ runtime: { name: 'node', version: node }, packageManager: [{ name: 'pnpm', version: pnpm }] });
  const ranged = repo({ 'package.json': JSON.stringify({ name: 'root', devEngines: engines('^26.0.0', '12') }) });
  const second = repo({ 'package.json': JSON.stringify({ name: 'root', devEngines: engines('26.15.0', '12.29.0') }), '.nvmrc': '26\n' });
  const field = repo({ 'package.json': JSON.stringify({ name: 'root', devEngines: engines('26.15.0', '12.29.0'), packageManager: 'pnpm@12.29.0' }) });
  try {
    const messages = (dir) => run(dir).problems.filter((p) => p.rule === 'runtime-pin-devengines').map((p) => p.message).join('\n');
    assert.match(messages(ranged), /devEngines\.runtime must pin node to an exact version, not "\^26\.0\.0"/);
    assert.match(messages(ranged), /devEngines\.packageManager must pin pnpm to an exact version, not "12"/);
    assert.match(messages(second), /\.nvmrc pins a version too/);
    assert.match(messages(field), /the packageManager field pins pnpm too/);
  } finally { for (const dir of [ranged, second, field]) rmSync(dir, { recursive: true }); }
});

test('only the root package.json may declare TypeScript', () => {
  const dir = repo({
    'package.json': JSON.stringify({ name: 'root', devDependencies: { typescript: 'npm:@typescript/typescript6@6.0.2' } }),
    'apps/storefront/package.json': JSON.stringify({ name: 'storefront', devDependencies: { typescript: '5.9.3' } }),
    'packages/cart/package.json': JSON.stringify({ name: 'cart', devDependencies: { '@typescript/native-preview': '7.0.0' } }),
    'packages/ui/package.json': JSON.stringify({ name: 'ui', peerDependencies: { typescript: '>=5' } }),
  });
  try {
    const found = run(dir).problems.filter((p) => p.rule === 'typescript-root-only').map((p) => `${p.file}: ${p.message}`).join('\n');
    assert.match(found, /apps\/storefront\/package\.json: typescript is declared in devDependencies/);
    assert.match(found, /packages\/cart\/package\.json: @typescript\/native-preview is declared in devDependencies/);
    assert.match(found, /packages\/ui\/package\.json: typescript is declared in peerDependencies/);
    assert.doesNotMatch(found, /^package\.json/m, 'the root may declare it');
  } finally { rmSync(dir, { recursive: true }); }
});

test('runtime pins must agree', () => {
  const ok = repo({
    '.mise.toml': '[tools]\nnode = "24"\n"npm:pnpm" = "11.1.0"\n',
    'package.json': JSON.stringify({ name: 'root', engines: { node: '>=24' }, packageManager: 'pnpm@11.1.0' }),
    '.github/workflows/ci.yml': 'jobs:\n  a:\n    steps:\n      - uses: pnpm/action-setup@v4\n        with:\n          version: 11.1.0\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 24\n',
  });
  const drift = repo({
    '.mise.toml': '[tools]\nnode = "22"\n',
    '.github/workflows/ci.yml': 'jobs:\n  a:\n    steps:\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 24\n',
    'infra/Dockerfile': 'FROM node:26-slim\n',
  });
  try {
    assert.deepEqual(rules(ok), []);
    const { problems } = run(drift);
    assert.deepEqual(problems.map((p) => p.rule), ['runtime-pin-drift']);
    assert.match(problems[0].message, /22 in \.mise\.toml/);
    assert.match(problems[0].message, /26 in infra\/Dockerfile/);
  } finally { rmSync(ok, { recursive: true }); rmSync(drift, { recursive: true }); }
});

test('a test that asserts a 1-3 letter pattern is absent fails, since a random temp name can contain it (FD-005)', () => {
  const flagged = (text, file = 'tests/x/a.test.mjs') => checkChanceAbsence(file, text).map((p) => p.line);
  const re = (body) => `/${body}/`;
  assert.deepEqual(flagged(`assert.doesNotMatch(git('worktree', 'list'), ${re('wt')});`), [1], 'the #86 flake: /tmp/factory-clean-45Wkwt matched it');
  assert.deepEqual(flagged(`x\nexpect(out).not.toMatch(${re('ab1')}i);`), [2]);
  assert.deepEqual(flagged('assert.doesNotMatch(out, /\\bwt\\b/);'), [], 'a word boundary cannot fall inside a random name');
  assert.deepEqual(flagged('assert.doesNotMatch(head, /```/);'), [], 'a temp name is letters and digits only');
  assert.deepEqual(flagged('assert.doesNotMatch(out, /worktree/);'), [], 'four or more letters almost never appear by chance');
  assert.deepEqual(flagged('assert.match(out, /wt/);'), [], 'a pattern that must be present fails loudly, not by chance');
  assert.deepEqual(flagged(`assert.doesNotMatch(out, ${re('wt')});`, 'tools/x.mjs'), [], 'only test files');
  assert.equal(checkChanceAbsence('tests/x/a.test.mjs', `assert.doesNotMatch(o, ${re('wt')});`)[0].rule, 'chance-absence');
});

function sourceRules(source, file = 'x.ts', syntax = 'js') {
  const all = new Set(source.split('\n').map((_, i) => i + 1));
  return checkCommentSources(file, extractComments(source, syntax), source, new Map([[file, all]])).map((p) => `${p.rule}:${p.line}`);
}

test('a new comment must link a URL or cite one of our documents (FD-006)', () => {
  assert.deepEqual(sourceRules('const a = 1; // keep it small for now\n'), ['comment-without-source:1']);
  assert.deepEqual(sourceRules('// the timer patches the render loop\n// until we fix it properly\nrun();\n'), ['comment-without-source:1']);
  assert.deepEqual(sourceRules('/* why: the queue drops jobs */\n'), ['comment-without-source:1']);
  assert.deepEqual(sourceRules('# retry twice\n', 'x.py', 'hash'), ['comment-without-source:1']);
  assert.deepEqual(sourceRules('/* tile spacing */\n', 'x.css', 'css'), ['comment-without-source:1']);
  assert.deepEqual(sourceRules('// hash the body with SHA-256 first\n'), ['comment-without-source:1'], 'a standard name is not a document id');
  for (const ok of [
    '// works around https://github.com/nodejs/node/issues/1\n',
    '// the order is fixed by FD-005\n',
    '// see docs/adr/0033-code-quality-gates-for-agent-written-code.md\n',
    '// ADR-0033 and R-DESIGN-012\n',
    '// BR-PRC-004: totals round half up\n',
    '// TODO(T0-041): handle expiry\n',
    '// G-005 runs this\n',
    '// merges carts by summing quantities (CHK-001)\n',
    '// first line of a group\n// cites factory/DECISIONS.md on its second line\n',
  ]) assert.deepEqual(sourceRules(ok), [], ok);
});

test('doc comments on exports and tool directives need no source (FD-006)', () => {
  assert.deepEqual(sourceRules('/** Reserves stock for a cart line. */\nexport function reserve() {}\n'), []);
  assert.deepEqual(sourceRules('/**\n * The cart total in cents.\n */\n\nexport const total = 1;\n'), []);
  assert.deepEqual(sourceRules('/** Not exported, so it is a plain comment. */\nfunction local() {}\n'), ['comment-without-source:1']);
  for (const ok of [
    '// @ts-expect-error the library types lag the runtime\n',
    '// eslint-disable-next-line no-console -- the CLI prints its report\n',
    '/// <reference types="node" />\n',
    '// @vitest-environment jsdom\n',
  ]) assert.deepEqual(sourceRules(ok), [], ok);
  assert.deepEqual(sourceRules('# shellcheck disable=SC2086\n', 'x.sh', 'hash'), []);
  assert.deepEqual(sourceRules('# keep the cache warm\n', 'ci.yml', 'hash'), [], 'YAML comments are configuration notes');
});

function gitRepo(files) {
  const root = repo(files);
  const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.test');
  git('config', 'user.name', 'Test');
  git('config', 'commit.gpgsign', 'false');
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  return { root, git };
}

test('only the comments a change adds are checked, staged or since a ref (FD-006)', () => {
  const { root, git } = gitRepo({ 'tools/a.mjs': '// an old note nobody sourced\nexport const a = 1;\n' });
  try {
    const sources = (options) => run(root, options).problems.filter((p) => p.rule === 'comment-without-source').map((p) => `${p.file}:${p.line}`);
    assert.deepEqual(sources({ staged: false, files: [] }), [], 'a full scan leaves existing comments alone');
    writeFileSync(path.join(root, 'tools/a.mjs'), '// an old note nobody sourced\nexport const a = 1;\n// a new excuse\nexport const b = 2;\n');
    git('add', '-A');
    assert.deepEqual(sources({ staged: true, files: [] }), ['tools/a.mjs:3']);
    git('checkout', '-q', '-b', 'feature');
    git('commit', '-q', '-m', 'add b');
    assert.deepEqual(sources({ staged: false, since: 'main', files: [] }), ['tools/a.mjs:3']);
    assert.throws(() => run(root, { staged: false, since: 'no-such-ref', files: [] }), /--since no-such-ref: no such commit/);
  } finally { rmSync(root, { recursive: true }); }
});

test('a regex literal is code, not a comment, even with slashes or quotes in it (FD-006)', () => {
  const lines = (source) => extractComments(source, 'js').map((c) => c.startLine);
  assert.deepEqual(lines("const url = /https?:\\/\\//;\nconst q = /['\"]/g;\nconst a = 1;\n"), []);
  assert.deepEqual(lines("function f(s) {\n  return /\\/\\/ x/.test(s) && s.split(/[/']/);\n}\n// a real one\n"), [4]);
  assert.deepEqual(lines('const half = total / 2; // FD-006\nconst ratio = a / b / c;\n'), [1]);
  assert.deepEqual(lines("if (ok) x = [/'/, /\"/];\n/* block */\n"), [2]);
});

test('a Python docstring is a string, not code or a comment (FD-006)', () => {
  const lines = (source) => extractComments(source, 'py').map((c) => c.startLine);
  assert.deepEqual(lines('"""Usage.\n\nFields: a, b # not a comment\n"""\nx = 1  # FD-006\n'), [5]);
  assert.deepEqual(lines("s = '''it's # here'''\n# real\n"), [2]);
  assert.deepEqual(lines('s = "a # b"\n'), []);
});

test('in shell and YAML a # starts a comment only at the start of a word (FD-006)', () => {
  const lines = (source) => extractComments(source, 'hash').map((c) => c.startLine);
  assert.deepEqual(lines('if [ ${#need[@]} -gt 0 ]; then\n  echo "a#b" x#y\nfi # FD-006\n# real\n'), [3, 4]);
  assert.deepEqual(lines('url: https://example.com/#anchor\nkey: value # note\n'), [2]);
});
