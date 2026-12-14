#!/usr/bin/env node
// Test-quality gate (G-058, docs/testing/test-quality-rules.md). Parses Vitest test files with the TypeScript
// compiler API, so it reads structure instead of guessing from text.
//
//   node tools/check-test-quality.mjs [--root DIR] [--json] [--write-baseline] [--init] [--files a.test.ts ...]
//
// Ratchet: files with no entry in tools/test-quality-baseline.json (all new test files) must have zero violations.
// A file with an entry may not exceed its recorded count for any rule, and the baseline must be lowered as soon as
// a count drops, so removed violations cannot be traded for new ones. `--write-baseline` refuses to record an
// increase; only `--init` (first creation) may write counts above zero without an existing baseline.
//
// Judgment rules (suppressible) accept `// tq-allow TQ-005 <reason of at least ten characters>` on the violating
// line or the line directly above it. Hard rules cannot be suppressed.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(HERE, '..');
const BASELINE_PATH = 'tools/test-quality-baseline.json';
const TASK_ID = /\b(?:T[0-9A-E]|S|X|DA)-\d{3}\b/;
const SKIP_DIRS = new Set(['node_modules', '.next', 'coverage', 'dist', 'build', 'fixtures']);
const TEST_FILE = /\.test\.(?:ts|tsx)$/;
const MIN_REASON = 10;

/** Rule catalogue. `suppressible: true` marks judgment rules that accept a written `tq-allow` reason. */
export const RULES = {
  'TQ-001': { title: 'focused test (.only) left in the suite', suppressible: false },
  'TQ-002': { title: 'skipped or todo test without a task id', suppressible: false },
  'TQ-003': { title: 'test contains no assertion', suppressible: false },
  'TQ-004': { title: 'snapshot assertion', suppressible: false },
  'TQ-005': { title: 'interaction assertion on a test double', suppressible: true },
  'TQ-006': { title: 'any-cast in a test', suppressible: false },
  'TQ-007': { title: 'uncontrolled time or randomness', suppressible: true },
  'TQ-008': { title: 'tautological assertion', suppressible: false },
  'TQ-009': { title: 'mock of one of our own modules', suppressible: true },
  'TQ-010': { title: 'branching or looping inside a test body', suppressible: true },
  'TQ-011': { title: 'only weak assertions (defined, truthy, not null)', suppressible: false },
  'TQ-012': { title: 'invalid tq-allow comment', suppressible: false },
  'TQ-013': { title: 'test acts after it has asserted', suppressible: true },
};

const TEST_ROOTS = new Set(['it', 'test']);
const SUITE_ROOTS = new Set(['describe', 'suite']);
const SUITE_MODIFIERS = new Set(['only', 'skip', 'todo', 'concurrent', 'sequential', 'shuffle', 'each', 'for', 'runIf', 'skipIf']);
const MODIFIERS = new Set(['only', 'skip', 'todo', 'concurrent', 'fails', 'sequential', 'each', 'for', 'runIf', 'skipIf']);
const CHAIN_PASS = new Set(['not', 'resolves', 'rejects']);
const SNAPSHOT = new Set(['toMatchSnapshot', 'toMatchInlineSnapshot', 'toMatchFileSnapshot', 'toThrowErrorMatchingSnapshot', 'toThrowErrorMatchingInlineSnapshot']);
const INTERACTION = /^(?:toHaveBeenCalled|toBeCalled|toHaveBeenLastCalledWith|toHaveBeenNthCalledWith|toHaveLastReturnedWith|toHaveNthReturnedWith)/;
const WEAK = new Set(['toBeDefined', 'toBeTruthy']);
const WEAK_NEGATED = new Set(['toBeNull', 'toBeUndefined', 'toBeFalsy']);
const FAKE_TIME = /\b(?:useFakeTimers|setSystemTime)\b/;
const ASSERTION_HELPER = /^(?:expect|assert|verify)/;

const RECORDED = new Set(['calls', 'lastCall']);

/** True when the expression reads `double.mock.calls` or `.lastCall`, directly or through a name in `tainted`. */
function readsRecordedCalls(node, tainted) {
  if (ts.isPropertyAccessExpression(node)) {
    if (RECORDED.has(node.name.text) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'mock') return true;
    return readsRecordedCalls(node.expression, tainted); // a property name is not a use of a variable
  }
  if (ts.isIdentifier(node)) return tainted.has(node.text);
  if (ts.isPropertyAssignment(node)) return readsRecordedCalls(node.initializer, tainted);
  return ts.forEachChild(node, (child) => readsRecordedCalls(child, tainted) || undefined) ?? false;
}

function boundNames(name) {
  if (ts.isIdentifier(name)) return [name.text];
  return name.elements.flatMap((element) => (ts.isOmittedExpression(element) ? [] : boundNames(element.name)));
}

/**
 * Names that hold recorded calls, or return them, among the declarations under `scope`.
 * With `outerOnly`, test and function bodies are not entered, so their locals do not leak to other scopes.
 */
function recordedCallNames(scope, inherited, outerOnly) {
  const tainted = new Set(inherited);
  const declarations = [];
  const visit = (node) => {
    if (outerOnly && ts.isCallExpression(node) && describeTestCall(node)) return;
    if (ts.isVariableDeclaration(node)) {
      const source = node.initializer ?? (ts.isForOfStatement(node.parent.parent) ? node.parent.parent.expression : null);
      if (source) declarations.push([boundNames(node.name), source]);
    }
    if (ts.isFunctionDeclaration(node) && node.name && node.body) declarations.push([[node.name.text], node.body]);
    if (outerOnly && ts.isFunctionDeclaration(node)) return;
    if (outerOnly && ts.isVariableDeclaration(node)) return;
    ts.forEachChild(node, visit);
  };
  visit(scope);
  for (let grew = true; grew; ) {
    grew = false;
    for (const [names, source] of declarations) {
      if (!readsRecordedCalls(source, tainted)) continue;
      for (const name of names) {
        if (!tainted.has(name)) {
          tainted.add(name);
          grew = true;
        }
      }
    }
  }
  return tainted;
}

const INTERACTORS = new Set(['fireEvent', 'userEvent', 'user']);
const ACTING_CALLS = new Set(['fireEvent', 'rerender', 'act']);

/** True when the call drives the code under test: an event, a user gesture, a rerender, `act`, or a helper in `helpers`. */
function isActingCall(call, helpers) {
  const head = call.expression;
  if (ts.isIdentifier(head)) return ACTING_CALLS.has(head.text) || helpers.has(head.text);
  if (!ts.isPropertyAccessExpression(head)) return false;
  if (head.name.text === 'rerender') return true;
  return ts.isIdentifier(head.expression) && INTERACTORS.has(head.expression.text);
}

function containsActingCall(node, helpers) {
  if (ts.isCallExpression(node) && isActingCall(node, helpers)) return true;
  return ts.forEachChild(node, (child) => containsActingCall(child, helpers) || undefined) ?? false;
}

/** Names of the file's functions that act, directly or through each other, so a helper cannot hide a second act. */
function actingHelperNames(sf) {
  const bodies = [];
  const visit = (node) => {
    if (ts.isCallExpression(node) && describeTestCall(node)) return;
    if (ts.isFunctionDeclaration(node) && node.name && node.body) bodies.push([node.name.text, node.body]);
    const value = ts.isVariableDeclaration(node) ? node.initializer : null;
    if (value && ts.isIdentifier(node.name) && (ts.isArrowFunction(value) || ts.isFunctionExpression(value))) bodies.push([node.name.text, value.body]);
    ts.forEachChild(node, visit);
  };
  visit(sf);
  const helpers = new Set();
  for (let grew = true; grew; ) {
    grew = false;
    for (const [name, body] of bodies) {
      if (!helpers.has(name) && containsActingCall(body, helpers)) {
        helpers.add(name);
        grew = true;
      }
    }
  }
  return helpers;
}

function lineOf(sf, node) {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
}

function containsCall(node) {
  let found = false;
  const visit = (child) => {
    if (ts.isCallExpression(child) || ts.isNewExpression(child)) found = true;
    else ts.forEachChild(child, visit);
  };
  visit(node);
  return found;
}

/** Describes `it(...)`, `test.skip(...)`, `it.each(table)(...)`; returns null for any other call. */
function describeTestCall(call) {
  let callee = call.expression;
  if (ts.isCallExpression(callee)) callee = callee.expression; // it.each(table)(name, fn)
  const names = [];
  let current = callee;
  while (ts.isPropertyAccessExpression(current)) {
    names.unshift(current.name.text);
    current = current.expression;
  }
  if (!ts.isIdentifier(current) || !TEST_ROOTS.has(current.text)) return null;
  if (!names.every((name) => MODIFIERS.has(name))) return null;
  const callback = call.arguments.find((arg) => ts.isArrowFunction(arg) || ts.isFunctionExpression(arg));
  return { modifiers: new Set(names), callback: callback ?? null };
}

/** The modifiers of `describe.skip(...)` or `suite.only.each(table)(...)`; null for any other call. */
function suiteModifiers(call) {
  if (ts.isCallExpression(call.parent) && call.parent.expression === call) return null; // the table of .each
  let current = ts.isCallExpression(call.expression) ? call.expression.expression : call.expression;
  const names = [];
  while (ts.isPropertyAccessExpression(current)) {
    names.unshift(current.name.text);
    current = current.expression;
  }
  if (!ts.isIdentifier(current) || !SUITE_ROOTS.has(current.text)) return null;
  return names.every((name) => SUITE_MODIFIERS.has(name)) ? new Set(names) : null;
}

/** True for `any`, `any[]`, `readonly any[]`, `Array<any>` and `ReadonlyArray<any>`. */
function isAnyType(type) {
  if (type.kind === ts.SyntaxKind.AnyKeyword) return true;
  if (ts.isArrayTypeNode(type)) return isAnyType(type.elementType);
  if (ts.isTypeOperatorNode(type)) return isAnyType(type.type);
  if (ts.isTypeReferenceNode(type) && ts.isIdentifier(type.typeName) && ['Array', 'ReadonlyArray'].includes(type.typeName.text)) {
    return type.typeArguments?.some(isAnyType) ?? false;
  }
  return false;
}

/** Returns `{ matcher, negated, subject, expected }` for `expect(x).not.toBe(y)`; null otherwise. */
function describeAssertion(call) {
  if (!ts.isPropertyAccessExpression(call.expression)) return null;
  const matcher = call.expression.name.text;
  let negated = false;
  let current = call.expression.expression;
  while (ts.isPropertyAccessExpression(current) && CHAIN_PASS.has(current.name.text)) {
    if (current.name.text === 'not') negated = true;
    current = current.expression;
  }
  if (!ts.isCallExpression(current)) return null;
  const head = current.expression;
  const isExpect = (ts.isIdentifier(head) && head.text === 'expect') ||
    (ts.isPropertyAccessExpression(head) && ts.isIdentifier(head.expression) && head.expression.text === 'expect' && head.name.text === 'soft');
  if (!isExpect) return null;
  return { matcher, negated, subject: current.arguments[0], expected: call.arguments[0] };
}

function isAssertionCall(call) {
  if (describeAssertion(call)) return true;
  const head = call.expression;
  if (ts.isIdentifier(head)) return ASSERTION_HELPER.test(head.text);
  if (ts.isPropertyAccessExpression(head)) {
    if (ts.isIdentifier(head.expression) && head.expression.text === 'expect') return true; // expect.assertions, expect.hasAssertions
    return ASSERTION_HELPER.test(head.name.text);
  }
  return false;
}

function isWeak(assertion) {
  return assertion.negated ? WEAK_NEGATED.has(assertion.matcher) : WEAK.has(assertion.matcher);
}

function parseAllows(text) {
  const allows = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, index) => {
    const match = /\/\/\s*tq-allow\b(.*)$/.exec(line);
    if (!match) return;
    const rest = match[1].trim();
    const rule = /^(TQ-\d{3})\b\s*(.*)$/.exec(rest);
    allows.push({ line: index + 1, rule: rule?.[1] ?? null, reason: (rule?.[2] ?? '').replace(/^[-:–—]\s*/, '').trim() });
  });
  return allows;
}

/** Analyses one test file. Returns `{ violations, tests, suppressed }`; every violation is `{ rule, line, message }`. */
export function analyzeSource(fileName, text) {
  const kind = fileName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, kind);
  const found = [];
  const add = (rule, node, message) => found.push({ rule, line: lineOf(sf, node), message });
  let tests = 0;
  const taskCommentLines = new Set();
  text.split(/\r?\n/).forEach((line, index) => {
    if (/\/\//.test(line) && TASK_ID.test(line)) taskCommentLines.add(index + 1);
  });
  const fakesTime = FAKE_TIME.test(text);
  const sharedRecorded = recordedCallNames(sf, [], true);
  const actingHelpers = actingHelperNames(sf);

  const hasTaskId = (call) => {
    const line = lineOf(sf, call);
    return taskCommentLines.has(line) || taskCommentLines.has(line - 1) || call.arguments.some((arg) => ts.isStringLiteralLike(arg) && TASK_ID.test(arg.text));
  };

  function inspectSuite(call, modifiers) {
    if (modifiers.has('only')) add('TQ-001', call, 'remove `.only`; a focused suite silently disables the rest of the file');
    if ((modifiers.has('skip') || modifiers.has('todo')) && !hasTaskId(call)) {
      add('TQ-002', call, 'a skipped or todo suite needs a task id (for example `// T0-027: reason`) on this line or the line above');
    }
  }

  function inspectTest(call, info) {
    tests += 1;
    if (info.modifiers.has('only')) add('TQ-001', call, 'remove `.only`; a focused test silently disables the rest of the suite');
    const skipped = info.modifiers.has('skip') || info.modifiers.has('todo') || info.modifiers.has('skipIf');
    if (skipped && !hasTaskId(call)) {
      add('TQ-002', call, 'a skipped or todo test needs a task id (for example `// T0-027: reason`) on this line or the line above');
    }
    if (!info.callback || info.modifiers.has('todo') || skipped) return;

    const assertions = [];
    let assertionCalls = 0;
    const visit = (node) => {
      if (ts.isCallExpression(node)) {
        if (isAssertionCall(node)) assertionCalls += 1;
        const assertion = describeAssertion(node);
        if (assertion) assertions.push({ ...assertion, node });
      }
      if (ts.isIfStatement(node) || ts.isSwitchStatement(node) || ts.isForStatement(node) || ts.isForOfStatement(node) || ts.isForInStatement(node) || ts.isWhileStatement(node) || ts.isDoStatement(node)) {
        add('TQ-010', node, 'tests are straight-line arrange, act, assert; split the branches into separate tests or use `it.each`');
      }
      ts.forEachChild(node, visit);
    };
    visit(info.callback.body);

    // Post-order, so a call written inside `expect(...)` counts as happening before that assertion.
    let asserted = false;
    let actedLate = null;
    const order = (node) => {
      ts.forEachChild(node, order);
      if (!ts.isCallExpression(node)) return;
      if (isAssertionCall(node)) asserted = true;
      else if (asserted && !actedLate && isActingCall(node, actingHelpers)) actedLate = node;
    };
    order(info.callback.body);
    if (actedLate) add('TQ-013', actedLate, 'one act per test: split the steps into separate tests, or arrange the earlier state without asserting it');

    if (assertionCalls === 0) add('TQ-003', call, 'no assertion: the test passes whatever the code does (name helpers expect*, assert* or verify* so this check can see them)');
    if (assertions.length > 0 && assertions.every(isWeak)) add('TQ-011', call, 'every assertion is weak (defined, truthy, not null); assert the actual value');
    const recorded = recordedCallNames(info.callback.body, sharedRecorded, false);
    for (const assertion of assertions) {
      const onRecordedCalls = [assertion.subject, assertion.expected].some((side) => side && readsRecordedCalls(side, recorded));
      if (SNAPSHOT.has(assertion.matcher)) add('TQ-004', assertion.node, 'assert the specific behaviour instead of a snapshot; snapshots fail on every harmless change and get approved without reading');
      if (INTERACTION.test(assertion.matcher) || onRecordedCalls) add('TQ-005', assertion.node, 'verify the result a user or caller can observe; interactions are only worth asserting at an unmanaged boundary');
      // Two calls to the same function can be a real check (determinism, idempotence), so only call-free expressions are tautologies.
      if (['toBe', 'toEqual', 'toStrictEqual'].includes(assertion.matcher) && assertion.subject && assertion.expected && assertion.subject.getText(sf) === assertion.expected.getText(sf) && !assertion.negated && !containsCall(assertion.subject)) {
        add('TQ-008', assertion.node, 'the expected value is the same expression as the actual value; the assertion cannot fail');
      }
    }
  }

  function walk(node) {
    if (ts.isCallExpression(node)) {
      const info = describeTestCall(node);
      if (info) inspectTest(node, info);
      const suite = suiteModifiers(node);
      if (suite) inspectSuite(node, suite);
      const head = node.expression;
      if (ts.isPropertyAccessExpression(head) && ts.isIdentifier(head.expression) && head.expression.text === 'vi' && (head.name.text === 'mock' || head.name.text === 'doMock')) {
        const spec = node.arguments[0];
        if (spec && ts.isStringLiteralLike(spec) && (spec.text.startsWith('.') || spec.text.startsWith('@/'))) {
          add('TQ-009', node, `mocking our own module "${spec.text}" couples the test to implementation; fake the edge (network, clock, framework) instead`);
        }
      }
      if (!fakesTime) {
        if (ts.isPropertyAccessExpression(head) && ts.isIdentifier(head.expression)) {
          const name = `${head.expression.text}.${head.name.text}`;
          if (name === 'Date.now' || name === 'Math.random' || name === 'performance.now') add('TQ-007', node, `${name}() makes the result depend on the run; use fake timers, a seeded value or an injected clock`);
        }
      }
    }
    if (!fakesTime && ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'Date' && (node.arguments?.length ?? 0) === 0) {
      add('TQ-007', node, 'new Date() makes the result depend on the run; use fake timers, a fixed date or an injected clock');
    }
    if ((ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) && isAnyType(node.type)) {
      add('TQ-006', node, 'cast to any hides a wrong shape; build a correctly typed fixture');
    }
    ts.forEachChild(node, walk);
  }
  walk(sf);

  const allows = parseAllows(text);
  const violations = [];
  let suppressed = 0;
  for (const allow of allows) {
    const rule = allow.rule && RULES[allow.rule];
    if (!rule || !rule.suppressible || allow.reason.length < MIN_REASON) {
      violations.push({ rule: 'TQ-012', line: allow.line, message: `tq-allow must name a suppressible rule and give a reason of at least ${MIN_REASON} characters` });
    }
  }
  for (const violation of found) {
    const rule = RULES[violation.rule];
    const allowed = rule.suppressible && allows.some((allow) => allow.rule === violation.rule && allow.reason.length >= MIN_REASON && (allow.line === violation.line || allow.line === violation.line - 1));
    if (allowed) suppressed += 1;
    else violations.push(violation);
  }
  violations.sort((a, b) => a.line - b.line || a.rule.localeCompare(b.rule));
  return { violations, tests, suppressed };
}

const TEST_ROOTS = ['apps', 'packages'];

function listTestFiles(root, dir) {
  if (dir === undefined) return TEST_ROOTS.flatMap((d) => listTestFiles(root, d)).sort();
  const absolute = path.join(root, dir);
  if (!existsSync(absolute)) return [];
  const out = [];
  for (const name of readdirSync(absolute)) {
    const rel = path.posix.join(dir.split(path.sep).join('/'), name);
    const full = path.join(root, rel);
    if (statSync(full).isDirectory()) {
      if (!SKIP_DIRS.has(name)) out.push(...listTestFiles(root, rel));
    } else if (TEST_FILE.test(name)) out.push(rel);
  }
  return out.sort();
}

function countByRule(violations) {
  const counts = {};
  for (const { rule } of violations) counts[rule] = (counts[rule] ?? 0) + 1;
  return counts;
}

export function loadBaseline(root) {
  const file = path.join(root, BASELINE_PATH);
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, 'utf8'));
}

/** Compares measured counts with the baseline. Returns `{ exceeded, stale }`. */
export function ratchet(results, baseline, scannedAll) {
  const exceeded = [];
  const stale = [];
  const recorded = baseline?.files ?? {};
  for (const [file, result] of Object.entries(results)) {
    const counts = countByRule(result.violations);
    const allowedCounts = recorded[file] ?? {};
    for (const [rule, count] of Object.entries(counts)) {
      if (count > (allowedCounts[rule] ?? 0)) exceeded.push({ file, rule, count, allowed: allowedCounts[rule] ?? 0 });
    }
    for (const [rule, allowed] of Object.entries(allowedCounts)) {
      if ((counts[rule] ?? 0) < allowed) stale.push({ file, rule, count: counts[rule] ?? 0, allowed });
    }
  }
  if (scannedAll) {
    for (const file of Object.keys(recorded)) {
      if (!(file in results)) stale.push({ file, rule: '*', count: 0, allowed: -1 });
    }
  }
  return { exceeded, stale };
}

export function run(root, options = {}) {
  const files = options.files?.length ? options.files.map((f) => f.split(path.sep).join('/')) : listTestFiles(root);
  const results = {};
  for (const file of files) {
    const full = path.join(root, file);
    if (!existsSync(full)) continue;
    results[file] = analyzeSource(file, readFileSync(full, 'utf8'));
  }
  const baseline = loadBaseline(root);
  const { exceeded, stale } = ratchet(results, baseline, !options.files?.length);
  return { results, baseline, exceeded, stale };
}

function measuredBaseline(results) {
  const files = {};
  for (const [file, result] of Object.entries(results)) {
    const counts = countByRule(result.violations);
    if (Object.keys(counts).length > 0) files[file] = Object.fromEntries(Object.entries(counts).sort());
  }
  return { version: 1, note: 'Ratchet baseline for tools/check-test-quality.mjs. Counts may only go down. Do not edit by hand.', files };
}

function main(argv) {
  const args = { root: DEFAULT_ROOT, json: false, write: false, init: false, files: [] };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--root') args.root = path.resolve(argv[++i]);
    else if (argv[i] === '--json') args.json = true;
    else if (argv[i] === '--write-baseline') args.write = true;
    else if (argv[i] === '--init') args.init = true;
    else if (argv[i] === '--files') { while (argv[i + 1] && !argv[i + 1].startsWith('--')) args.files.push(argv[++i]); }
    else { console.error(`check-test-quality: unknown argument ${argv[i]}`); return 2; }
  }
  const { results, baseline, exceeded, stale } = run(args.root, { files: args.files });

  if (args.write) {
    if (args.files.length) { console.error('check-test-quality: --write-baseline needs the full scan; do not pass --files'); return 2; }
    const next = measuredBaseline(results);
    if (baseline && !args.init) {
      if (exceeded.length) {
        console.error('check-test-quality: refusing to raise the baseline. Fix these violations instead:');
        for (const e of exceeded) console.error(`  ${e.file}: ${e.rule} is ${e.count}, baseline ${e.allowed}`);
        return 2;
      }
    } else if (baseline && args.init) {
      console.error('check-test-quality: --init is only for creating the first baseline');
      return 2;
    }
    writeFileSync(path.join(args.root, BASELINE_PATH), `${JSON.stringify(next, null, 2)}\n`);
    console.log(`check-test-quality: baseline written for ${Object.keys(next.files).length} files`);
    return 0;
  }

  if (args.json) {
    const summary = {};
    for (const [file, result] of Object.entries(results)) summary[file] = { tests: result.tests, suppressed: result.suppressed, counts: countByRule(result.violations), violations: result.violations };
    console.log(JSON.stringify({ files: summary, exceeded, stale }, null, 2));
    return exceeded.length || stale.length ? 1 : 0;
  }

  let failed = false;
  for (const { file, rule, count, allowed } of exceeded) {
    failed = true;
    console.error(`${file}: ${rule} ${RULES[rule].title}: ${count} found, ${allowed} allowed by the baseline`);
    for (const v of results[file].violations.filter((x) => x.rule === rule)) console.error(`  ${file}:${v.line}: ${v.rule}: ${v.message}`);
  }
  for (const { file, rule, count, allowed } of stale) {
    failed = true;
    console.error(allowed < 0
      ? `${file}: listed in the baseline but no longer exists; run \`node tools/check-test-quality.mjs --write-baseline\``
      : `${file}: ${rule} dropped to ${count} (baseline ${allowed}); lower the baseline with \`node tools/check-test-quality.mjs --write-baseline\``);
  }
  const total = Object.values(results).reduce((sum, r) => sum + r.tests, 0);
  if (failed) { console.error('check-test-quality: failed'); return 1; }
  console.log(`check-test-quality: ok (${Object.keys(results).length} files, ${total} tests)`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
