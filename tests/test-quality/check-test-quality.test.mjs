// Tests for tools/check-test-quality.mjs. Run: node --test tests/test-quality/check-test-quality.test.mjs
// Each rule has a failing fixture and a passing fixture, so the gate is proven able to fail (G-058 proof).
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { RULES, analyzeSource, ratchet, run } from '../../tools/check-test-quality.mjs';

const rulesOf = (source, name = 'x.test.ts') => analyzeSource(name, source).violations.map((v) => v.rule);
const wrap = (body) => `import { it, expect, vi } from "vitest"\nit("behaves", () => {\n${body}\n})\n`;

test('every rule has a title and a suppressibility flag', () => {
  for (const [id, rule] of Object.entries(RULES)) {
    assert.match(id, /^TQ-\d{3}$/);
    assert.ok(rule.title.length > 5);
    assert.equal(typeof rule.suppressible, 'boolean');
  }
});

test('TQ-001 flags a focused test', () => {
  assert.deepEqual(rulesOf('it.only("a", () => { expect(1).toBe(2 - 1) })'), ['TQ-001']);
  assert.deepEqual(rulesOf('it("a", () => { expect(1).toBe(2 - 1) })'), []);
});

test('TQ-002 flags skip and todo without a task id, accepts one with a task id', () => {
  assert.deepEqual(rulesOf('it.skip("a", () => { expect(1).toBe(1 + 0) })'), ['TQ-002']);
  assert.deepEqual(rulesOf('it.todo("later")'), ['TQ-002']);
  assert.deepEqual(rulesOf('// T0-027: waits for the harness\nit.skip("a", () => { expect(1).toBe(1 + 0) })'), []);
});

test('TQ-003 flags a test with no assertion and accepts helper assertions', () => {
  assert.deepEqual(rulesOf(wrap('const a = 1 + 1')), ['TQ-003']);
  assert.deepEqual(rulesOf(wrap('expect(1 + 1).toBe(2)')), []);
  assert.deepEqual(rulesOf(wrap('assertValid(1 + 1)')), []);
  assert.deepEqual(rulesOf(wrap('expectValid(1 + 1)')), []);
  assert.deepEqual(rulesOf(wrap('expect.assertions(1)')), []);
});

test('TQ-003 reads it.each callbacks', () => {
  assert.deepEqual(rulesOf('it.each([1, 2])("n %i", (n) => { const x = n })'), ['TQ-003']);
  assert.deepEqual(rulesOf('it.each([1, 2])("n %i", (n) => { expect(n + 1).toBeGreaterThan(n) })'), []);
});

test('TQ-004 flags snapshots', () => {
  assert.deepEqual(rulesOf(wrap('expect({ a: 1 }).toMatchSnapshot()')), ['TQ-004']);
  assert.deepEqual(rulesOf(wrap('expect({ a: 1 }).toMatchInlineSnapshot()')), ['TQ-004']);
});

test('TQ-005 flags interaction assertions and honours a written reason', () => {
  assert.deepEqual(rulesOf(wrap('const send = vi.fn()\nexpect(send).toHaveBeenCalledWith(1)')), ['TQ-005']);
  assert.deepEqual(rulesOf(wrap('const send = vi.fn()\n// tq-allow TQ-005 outgoing email is observable behaviour\nexpect(send).toHaveBeenCalledWith(1)')), []);
  assert.equal(analyzeSource('x.test.ts', wrap('const send = vi.fn()\n// tq-allow TQ-005 outgoing email is observable behaviour\nexpect(send).toHaveBeenCalledTimes(1)')).suppressed, 1);
});

test('TQ-013 flags a test that acts again after asserting', () => {
  const click = 'fireEvent.click(button)\n';
  const check = 'expect(panel.textContent).toBe("open")\n';
  assert.deepEqual(rulesOf(wrap(`${click}${check}${click}${check}`)), ['TQ-013']);
  assert.deepEqual(rulesOf(wrap(`${check}await user.type(field, "a")\n${check}`)), ['TQ-013']);
  assert.deepEqual(rulesOf(wrap(`${check}rerender(view)\n${check}`)), ['TQ-013']);
  assert.deepEqual(rulesOf(wrap(`${check}await act(async () => vi.advanceTimersByTime(5))\n${check}`)), ['TQ-013']);
  assert.deepEqual(rulesOf(wrap(`${click}${click}${check}`)), []);
  assert.deepEqual(rulesOf(wrap(`${check}${check}`)), []);
});

test('TQ-013 follows helpers that act, and counts a test once', () => {
  const helper = 'function open() { fireEvent.click(button) }\nconst close = () => open()\n';
  const body = 'open()\nexpect(a).toBe(1)\nclose()\nexpect(a).toBe(2)\nclose()\nexpect(a).toBe(3)';
  assert.deepEqual(rulesOf(`${helper}${wrap(body)}`), ['TQ-013']);
  assert.deepEqual(rulesOf(`function read() { return panel.textContent }\n${wrap('expect(a).toBe(1)\nread()\nexpect(a).toBe(2)')}`), []);
});

test('TQ-013 honours a written reason', () => {
  const body = 'expect(a).toBe(1)\n// tq-allow TQ-013 toggling twice is the behaviour under test\nfireEvent.click(b)\nexpect(a).toBe(2)';
  assert.deepEqual(rulesOf(wrap(body)), []);
});

test('TQ-005 flags assertions that read the calls recorded by a double', () => {
  const double = 'const send = vi.fn()\n';
  assert.deepEqual(rulesOf(wrap(`${double}expect(send.mock.calls).toHaveLength(1)`)), ['TQ-005']);
  assert.deepEqual(rulesOf(wrap(`${double}expect(send.mock.calls[0]?.[0]).toBe("a")`)), ['TQ-005']);
  assert.deepEqual(rulesOf(wrap(`${double}expect(send.mock.lastCall).toEqual(["a"])`)), ['TQ-005']);
  assert.deepEqual(rulesOf(wrap(`${double}expect(vi.mocked(send).mock.calls[0]).toEqual([1])`)), ['TQ-005']);
});

test('TQ-005 follows recorded calls through variables and helpers', () => {
  const double = 'const send = vi.fn()\n';
  assert.deepEqual(rulesOf(wrap(`${double}const [url] = send.mock.calls[0]\nexpect(url).toBe("a")`)), ['TQ-005']);
  assert.deepEqual(rulesOf(wrap(`${double}const call = send.mock.calls[0]\nconst body = JSON.parse(call[1])\nexpect(body.id).toBe(1)`)), ['TQ-005']);
  assert.deepEqual(rulesOf(`${double}function sentUrls() { return send.mock.calls.map(([url]) => url) }\n${wrap('expect(sentUrls()).toEqual(["a"])')}`), ['TQ-005']);
  assert.deepEqual(rulesOf(`${double}const sentBody = () => send.mock.calls[0][1]\n${wrap('const body = sentBody()\nexpect(body).toBe("a")')}`), ['TQ-005']);
});

test('TQ-005 leaves values that only share a name with another test alone', () => {
  const source = `const send = vi.fn()
it("a", () => {
  const url = send.mock.calls[0]
  // tq-allow TQ-005 outgoing requests are observable behaviour
  expect(url).toBe("a")
})
it("b", () => {
  const url = buildUrl()
  expect(url).toBe("b")
})
`;
  assert.deepEqual(rulesOf(source), []);
  assert.deepEqual(rulesOf(wrap('const result = { calls: 1 }\nexpect(result.calls).toBe(1)')), []);
});

test('TQ-006 flags any-casts', () => {
  assert.deepEqual(rulesOf(wrap('const value = { a: 1 } as any\nexpect(value.a).toBe(1)')), ['TQ-006']);
  assert.deepEqual(rulesOf(wrap('const value = { a: 1 } as const\nexpect(value.a).toBe(1)')), []);
});

test('TQ-007 flags uncontrolled time and randomness unless time is faked in the file', () => {
  assert.deepEqual(rulesOf(wrap('const t = Date.now()\nexpect(t).toBeGreaterThan(0)')), ['TQ-007']);
  assert.deepEqual(rulesOf(wrap('const t = new Date()\nexpect(t.getTime()).toBeGreaterThan(0)')), ['TQ-007']);
  assert.deepEqual(rulesOf(wrap('const r = Math.random()\nexpect(r).toBeLessThan(2)')), ['TQ-007']);
  assert.deepEqual(rulesOf(wrap('const t = new Date("2026-01-01T00:00:00Z")\nexpect(t.getUTCFullYear()).toBe(2026)')), []);
  assert.deepEqual(rulesOf(`vi.useFakeTimers()\n${wrap('const t = Date.now()\nexpect(t).toBeGreaterThan(0)')}`), []);
});

test('TQ-008 flags an assertion that compares an expression with itself', () => {
  assert.deepEqual(rulesOf(wrap('const a = compute()\nexpect(a).toBe(a)')), ['TQ-008']);
  assert.deepEqual(rulesOf(wrap('const a = compute()\nexpect(a).toBe(4)')), []);
  assert.deepEqual(rulesOf(wrap('const a = compute()\nexpect(a.total).toEqual(a.total)')), ['TQ-008']);
  assert.deepEqual(rulesOf(wrap('expect(redact(input)).toBe(redact(input))')), [], 'calling twice is a determinism check, not a tautology');
});

test('TQ-009 flags mocks of our own modules, not of packages', () => {
  assert.deepEqual(rulesOf(`vi.mock("./catalog")\n${wrap('expect(1 + 1).toBe(2)')}`), ['TQ-009']);
  assert.deepEqual(rulesOf(`vi.mock("@/platform/commerce/catalog")\n${wrap('expect(1 + 1).toBe(2)')}`), ['TQ-009']);
  assert.deepEqual(rulesOf(`vi.mock("next/headers")\n${wrap('expect(1 + 1).toBe(2)')}`), []);
});

test('TQ-010 flags branching and loops in the test body', () => {
  assert.deepEqual(rulesOf(wrap('const rows = [1, 2]\nfor (const r of rows) { expect(r).toBeGreaterThan(0) }')), ['TQ-010']);
  assert.deepEqual(rulesOf(wrap('const x = pick()\nif (x) { expect(x).toBe(1) }')), ['TQ-010']);
  assert.deepEqual(rulesOf(wrap('expect(pick()).toBe(1)')), []);
});

test('TQ-011 flags a test whose assertions are all weak', () => {
  assert.deepEqual(rulesOf(wrap('expect(build()).toBeDefined()')), ['TQ-011']);
  assert.deepEqual(rulesOf(wrap('expect(build()).not.toBeNull()')), ['TQ-011']);
  assert.deepEqual(rulesOf(wrap('expect(build()).toBeTruthy()\nexpect(build().id).toBe("a")')), []);
});

test('TQ-012 rejects a tq-allow with no reason, an unknown rule or a hard rule', () => {
  assert.deepEqual(rulesOf(wrap('const send = vi.fn()\n// tq-allow TQ-005\nexpect(send).toHaveBeenCalled()')).sort(), ['TQ-005', 'TQ-012']);
  assert.deepEqual(rulesOf(wrap('// tq-allow TQ-999 because reasons here\nexpect(1 + 1).toBe(2)')), ['TQ-012']);
  assert.deepEqual(rulesOf(wrap('// tq-allow TQ-003 this one is fine really\nconst a = 1')).sort(), ['TQ-003', 'TQ-012']);
});

test('tsx files parse', () => {
  assert.deepEqual(rulesOf('it("renders", () => { const el = <div />; expect(el.type).toBe("div") })', 'x.test.tsx'), []);
});

test('ratchet: a new file must be clean, a known file may not grow, and an improvement must be recorded', () => {
  const dirty = { violations: [{ rule: 'TQ-005', line: 1, message: '' }, { rule: 'TQ-005', line: 2, message: '' }] };
  const clean = { violations: [] };
  assert.equal(ratchet({ 'a.test.ts': dirty }, { files: {} }, true).exceeded.length, 1);
  assert.equal(ratchet({ 'a.test.ts': dirty }, { files: { 'a.test.ts': { 'TQ-005': 2 } } }, true).exceeded.length, 0);
  assert.equal(ratchet({ 'a.test.ts': dirty }, { files: { 'a.test.ts': { 'TQ-005': 1 } } }, true).exceeded.length, 1);
  assert.equal(ratchet({ 'a.test.ts': clean }, { files: { 'a.test.ts': { 'TQ-005': 2 } } }, true).stale.length, 1);
  assert.equal(ratchet({}, { files: { 'gone.test.ts': { 'TQ-005': 1 } } }, true).stale.length, 1);
  assert.equal(ratchet({}, { files: { 'gone.test.ts': { 'TQ-005': 1 } } }, false).stale.length, 0);
});

test('run scans apps and packages, applies the baseline and reports an unbaselined violation', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'tq-'));
  mkdirSync(path.join(root, 'packages/a/src'), { recursive: true });
  mkdirSync(path.join(root, 'tools'), { recursive: true });
  writeFileSync(path.join(root, 'packages/a/src/ok.test.ts'), wrap('expect(1 + 1).toBe(2)'));
  writeFileSync(path.join(root, 'packages/a/src/bad.test.ts'), wrap('const a = 1'));
  mkdirSync(path.join(root, 'src'), { recursive: true });
  writeFileSync(path.join(root, 'src/root.test.ts'), wrap('const a = 1'));
  const { exceeded, results } = run(root);
  assert.deepEqual(Object.keys(results).sort(), ['packages/a/src/bad.test.ts', 'packages/a/src/ok.test.ts']);
  assert.deepEqual(exceeded.map((e) => `${e.file}:${e.rule}`), ['packages/a/src/bad.test.ts:TQ-003']);
});

test('TQ-001 and TQ-002 apply to a whole suite as well as to one test', () => {
  const body = '() => { it("a", () => { expect(1).toBe(2 - 1) }) }';
  assert.deepEqual(rulesOf(`describe.only("s", ${body})`), ['TQ-001']);
  assert.deepEqual(rulesOf(`describe.skip("s", ${body})`), ['TQ-002']);
  assert.deepEqual(rulesOf(`describe.todo("later")`), ['TQ-002']);
  assert.deepEqual(rulesOf(`suite.only("s", ${body})`), ['TQ-001']);
  assert.deepEqual(rulesOf(`describe.concurrent.skip("s", ${body})`), ['TQ-002']);
  assert.deepEqual(rulesOf(`describe.only.each([1])("s %i", ${body})`), ['TQ-001']);
  assert.deepEqual(rulesOf(`// T0-027: waits for the harness\ndescribe.skip("s", ${body})`), []);
  assert.deepEqual(rulesOf(`describe("s", ${body})`), []);
});

test('a suite is not counted as a test', () => {
  const source = 'describe("s", () => { it("a", () => { expect(1).toBe(2 - 1) }) })';
  assert.equal(analyzeSource('x.test.ts', source).tests, 1);
});

test('TQ-006 flags a cast to an array of any', () => {
  const casts = ['any[]', 'any[][]', 'readonly any[]', 'Array<any>', 'ReadonlyArray<any>'];
  const found = casts.map((type) => rulesOf(wrap(`const list = [1] as ${type}\nexpect(list.length).toBe(1)`)));
  assert.deepEqual(found, casts.map(() => ['TQ-006']));
  assert.deepEqual(rulesOf(wrap('const list = [1] as number[]\nexpect(list.length).toBe(1)')), []);
});
