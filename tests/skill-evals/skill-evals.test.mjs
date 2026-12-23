import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caseHash, checkEvals, descriptionsHash, drifted, evalProgress, evalsNeeded, judge, nextRecord, PAIRED, runner, tally, worseByChance } from '../../tools/skill-evals.mjs';

const skill = (description) => `---\nname: x\ndescription: ${description}\n---\n\nBody.\n`;
const CASES = [
  { id: 'ut-1', prompt: 'add tests for formatMoney', expect: ['unit-test-design'] },
  { id: 'mg-1', prompt: 'write a migration', expect: ['writing-migrations'] },
];

function repositoryVersion({ skills = { 'unit-test-design': 'Use when writing tests.', 'writing-migrations': 'Use when writing a migration.' }, cases = CASES, record = null } = {}) {
  const files = new Map(Object.entries(skills).map(([n, d]) => [`.claude/skills/${n}/SKILL.md`, skill(d)]));
  files.set('tests/skill-triggers/cases.json', JSON.stringify({ cases }));
  if (record) files.set('tests/skill-triggers/results.json', JSON.stringify(record));
  return { read: (rel) => files.get(rel) ?? null, names: Object.keys(skills) };
}

const texts = (v) => new Map(v.names.map((n) => [n, v.read(`.claude/skills/${n}/SKILL.md`)]));
const recordFor = (v, results) => ({
  descriptions: descriptionsHash(texts(v)),
  runner: { model: 'claude-opus-5-6', cli: '2.1.357' },
  cases: Object.fromEntries(CASES.map((c) => [c.id, { hash: caseHash(c), runs: 3, passes: 3, got: [c.expect[0]], ...results?.[c.id] }])),
});

test('a change that touches no description and no case needs no trigger eval (FD-008)', () => {
  const before = repositoryVersion();
  assert.deepEqual(checkEvals(before, repositoryVersion()), []);
  assert.equal(evalsNeeded(before, repositoryVersion()).cases.length, 0);
});

test('a changed description needs every case run again against it (FD-008)', () => {
  const before = repositoryVersion();
  const skills = { 'unit-test-design': 'Use when writing or changing a unit test.', 'writing-migrations': 'Use when writing a migration.' };
  assert.match(checkEvals(before, repositoryVersion({ skills })).join('\n'), /results\.json is missing/);
  const stale = recordFor(before);
  assert.match(checkEvals(before, repositoryVersion({ skills, record: stale })).join('\n'), /every trigger case must run again/);
  const fresh = repositoryVersion({ skills });
  assert.deepEqual(checkEvals(before, repositoryVersion({ skills, record: recordFor(fresh) })), []);
  assert.equal(evalsNeeded(before, fresh).all, true);
});

test('a case may not start failing where the base passes it (FD-008, FD-011)', () => {
  const skills = { 'unit-test-design': 'Use when writing or changing a unit test.', 'writing-migrations': 'Use when writing a migration.' };
  const after = repositoryVersion({ skills });
  const broken = recordFor(after, { 'mg-1': { runs: 13, passes: 1, got: ['schema-design'], base: { runs: 10, passes: 10, got: ['writing-migrations'] } } });
  assert.match(checkEvals(repositoryVersion(), repositoryVersion({ skills, record: broken })).join('\n'), /mg-1: picked schema-design instead of writing-migrations in 12 of 13 runs, where the base passed 10 of 10 in the same session \(p = 0\.000\); reword the descriptions/);
  const alreadyFailing = repositoryVersion({ record: recordFor(repositoryVersion(), { 'mg-1': { passes: 0 } }) });
  assert.equal(checkEvals(alreadyFailing, repositoryVersion({ skills, record: broken })).length, 1, 'an old failure is no excuse when the base passes now');
});

test('a changed case needs a record of three runs of it as it is now (FD-008)', () => {
  const before = repositoryVersion({ record: recordFor(repositoryVersion()) });
  const cases = [CASES[0], { ...CASES[1], prompt: 'add a column to orders' }];
  const stale = repositoryVersion({ cases, record: recordFor(repositoryVersion()) });
  assert.match(checkEvals(before, stale).join('\n'), /mg-1: no record of 3 runs of this case as it is now/);
  const once = recordFor(repositoryVersion());
  once.cases['mg-1'] = { hash: caseHash(cases[1]), runs: 1, passes: 1, got: ['writing-migrations'] };
  assert.match(checkEvals(before, repositoryVersion({ cases, record: once })).join('\n'), /mg-1: no record of 3 runs/);
  once.cases['mg-1'].runs = 3;
  once.cases['mg-1'].passes = 2;
  assert.deepEqual(checkEvals(before, repositoryVersion({ cases, record: once })), []);
});

test('a run that failed to run is not a verdict, so an outage never passes or fails a case (FD-008)', () => {
  const skillCall = { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Grep', input: {} }, { type: 'tool_use', name: 'Skill', input: { skill: 'plugin:unit-test-design' } }] } };
  assert.deepEqual(judge(skillCall), { invoked: 'unit-test-design', note: 'skill' });
  assert.equal(judge({ type: 'assistant', message: { content: [{ type: 'text', text: 'hi' }] } }), null);
  // result events as claude 2.1.357 wrote them (FD-011): an answer, the turn cap, and an API error
  const answer = { type: 'result', subtype: 'success', is_error: false, terminal_reason: 'completed', stop_reason: 'end_turn', result: 'Use a provider; back off when it answers with a rate limit, so the gateway is never overloaded.' };
  assert.deepEqual(judge(answer), { invoked: 'none', note: 'result' }, 'an answer that discusses rate limits is a verdict (blp-2)');
  assert.deepEqual(judge({ type: 'result', subtype: 'error_max_turns', is_error: true, terminal_reason: 'max_turns', stop_reason: 'tool_use', result: '' }), { invoked: 'none', note: 'result' }, 'it kept searching instead of loading a skill');
  const apiError = { type: 'result', subtype: 'success', is_error: true, terminal_reason: 'api_error', api_error_status: 404, api_error_type: 'not_found_error', result: "There's an issue with the selected model" };
  assert.equal(judge(apiError).note, 'error', 'an API error is no verdict, though its subtype says success');
  assert.equal(judge({ ...apiError, api_error_status: 529, api_error_type: 'overloaded_error' }).note, 'error');
  assert.deepEqual(judge({ type: 'result', subtype: 'success', is_error: false, result: 'No, keep the id.' }), { invoked: 'none', note: 'result' }, 'a CLI without terminal_reason falls back to is_error');
  assert.equal(judge({ type: 'result', subtype: 'error_during_execution', is_error: true }).note, 'error');
  assert.deepEqual(runner({ type: 'system', subtype: 'init', model: 'claude-opus-5-6', claude_code_version: '2.1.357' }), { model: 'claude-opus-5-6', cli: '2.1.357' });
  assert.equal(runner(answer), null);

  const expect = ['none'];
  const runs = [{ invoked: 'none', note: 'result' }, { invoked: null, note: 'error' }, { invoked: null, note: 'timeout' }, { invoked: 'none', note: 'result' }];
  assert.deepEqual(tally(runs, expect), { runs: 2, passes: 2, errors: 2, got: ['none'] });
  assert.deepEqual(tally([{ invoked: 'x', note: 'skill' }, { invoked: null, note: 'closed' }], ['x']), { runs: 1, passes: 1, errors: 1, got: ['x'] });
});

test('a failing case blocks only when the base passed it in the same session; failing on both is drift (FD-011)', () => {
  const skills = { 'unit-test-design': 'Use when writing or changing a unit test.', 'writing-migrations': 'Use when writing a migration.' };
  const after = repositoryVersion({ skills });
  const failing = { runs: 13, passes: 0, got: ['none'] };
  const unpaired = repositoryVersion({ skills, record: recordFor(after, { 'mg-1': failing }) });
  assert.match(checkEvals(repositoryVersion(), unpaired).join('\n'), /mg-1: fails on the branch, with no run on the base in the same session/);
  const short = repositoryVersion({ skills, record: recordFor(after, { 'mg-1': { ...failing, base: { runs: 5, passes: 5, got: ['writing-migrations'] } } }) });
  assert.match(checkEvals(repositoryVersion(), short).join('\n'), /mg-1: fails on the branch, with no run on the base/);
  const both = repositoryVersion({ skills, record: recordFor(after, { 'mg-1': { ...failing, base: { runs: 10, passes: 1, got: ['none'] } } }) });
  assert.deepEqual(checkEvals(repositoryVersion(), both), []);
  assert.deepEqual(drifted(repositoryVersion(), both), ['mg-1']);
  assert.deepEqual(drifted(repositoryVersion(), repositoryVersion({ skills, record: recordFor(after) })), []);
  const coinFlip = repositoryVersion({ skills, record: recordFor(after, { 'mg-1': { runs: 13, passes: 6, got: ['none', 'writing-migrations'], base: { runs: 10, passes: 6, got: ['none', 'writing-migrations'] } } }) });
  assert.deepEqual(checkEvals(repositoryVersion(), coinFlip), [], 'a case the base passes as often by chance is noise, not the change');
  assert.deepEqual(drifted(repositoryVersion(), coinFlip), ['mg-1']);
  const branchShort = repositoryVersion({ skills, record: recordFor(after, { 'mg-1': { runs: 3, passes: 0, got: ['none'], base: { runs: 10, passes: 6, got: ['writing-migrations'] } } }) });
  assert.match(checkEvals(repositoryVersion(), branchShort).join('\n'), /mg-1: fails on the branch, with no run on the base/, 'the branch needs its paired runs too');
});

test('a case that failed before still blocks when the base in the same session does better (FD-011)', () => {
  const skills = { 'unit-test-design': 'Use when writing or changing a unit test.', 'writing-migrations': 'Use when writing a migration.' };
  const after = repositoryVersion({ skills });
  const before = repositoryVersion({ record: recordFor(repositoryVersion(), { 'mg-1': { passes: 0, got: ['none'] } }) });
  const broken = repositoryVersion({ skills, record: recordFor(after, { 'mg-1': { runs: 13, passes: 0, got: ['none'], base: { runs: 10, passes: 10, got: ['writing-migrations'] } } }) });
  assert.match(checkEvals(before, broken).join('\n'), /mg-1: picked none instead of writing-migrations in 13 of 13 runs, where the base passed 10 of 10/);
  const unpaired = repositoryVersion({ skills, record: recordFor(after, { 'mg-1': { runs: 3, passes: 0, got: ['none'] } }) });
  assert.deepEqual(checkEvals(before, unpaired), [], 'with no base to compare, a case that already failed does not block');
});

const RUNNER = { model: 'claude-opus-5-6', cli: '2.1.357' };
const run = (c, invoked, { phase = 'main', onBase = false, runner = RUNNER } = {}) => ({ id: c.id, invoked, note: invoked === 'none' ? 'result' : 'skill', phase, onBase, runner });
const many = (n, ...a) => Array.from({ length: n }, () => run(...a));
const [UT, MG] = CASES;

test('an eval session counts what it still lacks, and a case with no runs is not failing (FD-011)', () => {
  assert.deepEqual(evalProgress(CASES, []), { short: CASES, failing: [], unpaired: [] }, 'an outage queues no paired runs');
  const main = [...many(3, UT, 'unit-test-design'), ...many(3, MG, 'none')];
  assert.deepEqual(evalProgress(CASES, main), { short: [], failing: [MG], unpaired: [MG] });
  const paired = [...main, ...many(PAIRED, MG, 'none', { phase: 'paired' }), ...many(PAIRED - 1, MG, 'none', { phase: 'paired', onBase: true })];
  assert.deepEqual(evalProgress(CASES, paired).unpaired, [MG], 'one base run short');
  assert.deepEqual(evalProgress(CASES, [...paired, run(MG, 'none', { phase: 'paired', onBase: true })]).unpaired, []);
});

test('a record is written only from a complete session of one model, and only a full eval stamps the descriptions (FD-011)', () => {
  const after = repositoryVersion({ skills: { 'unit-test-design': 'Use when writing or changing a unit test.', 'writing-migrations': 'Use when writing a migration.' } });
  const committed = recordFor(repositoryVersion());
  const need = evalsNeeded(repositoryVersion(), after);
  assert.equal(need.all, true);
  const passing = [...many(3, UT, 'unit-test-design'), ...many(3, MG, 'writing-migrations')];
  const full = nextRecord({ saved: committed, cases: CASES, chosen: CASES, need, runs: passing, descriptions: need.descriptions });
  assert.equal(full.stamped, true);
  assert.equal(full.record.descriptions, need.descriptions);
  assert.deepEqual(checkEvals(repositoryVersion(), repositoryVersion({ skills: { 'unit-test-design': 'Use when writing or changing a unit test.', 'writing-migrations': 'Use when writing a migration.' }, record: full.record })), []);

  const narrow = nextRecord({ saved: committed, cases: CASES, chosen: [UT], need, runs: passing.filter((r) => r.id === 'ut-1'), descriptions: need.descriptions });
  assert.equal(narrow.stamped, false, 'an --ids rerun never stands in for a full eval');
  assert.equal(narrow.record.descriptions, committed.descriptions);
  assert.match(checkEvals(repositoryVersion(), repositoryVersion({ skills: { 'unit-test-design': 'Use when writing or changing a unit test.', 'writing-migrations': 'Use when writing a migration.' }, record: narrow.record })).join('\n'), /every trigger case must run again/);

  const failing = [...many(3, UT, 'unit-test-design'), ...many(3, MG, 'none')];
  assert.match(nextRecord({ saved: committed, cases: CASES, chosen: CASES, need, runs: failing, descriptions: need.descriptions }).problem, /lack runs \(mg-1\)/, 'a paired phase that did not finish is not written');
  const paired = [...failing, ...many(PAIRED, MG, 'none', { phase: 'paired' }), ...many(PAIRED, MG, 'writing-migrations', { phase: 'paired', onBase: true })];
  const compared = nextRecord({ saved: committed, cases: CASES, chosen: CASES, need, runs: paired, descriptions: need.descriptions }).record.cases['mg-1'];
  assert.deepEqual({ runs: compared.runs, passes: compared.passes, base: compared.base }, { runs: 13, passes: 0, base: { runs: 10, passes: 10, got: ['writing-migrations'] } });

  const mixed = passing.map((r, i) => (i === 0 ? { ...r, runner: { model: 'claude-opus-5-5', cli: '2.1.350' } } : r));
  assert.match(nextRecord({ saved: committed, cases: CASES, chosen: CASES, need, runs: mixed, descriptions: need.descriptions }).problem, /more than one model or CLI/);
  const older = { ...committed, runner: { model: 'claude-opus-5-5', cli: '2.1.350' } };
  assert.match(nextRecord({ saved: older, cases: CASES, chosen: [UT], need: null, runs: passing.filter((r) => r.id === 'ut-1'), descriptions: need.descriptions }).problem, /run every case again, without --ids/, 'a narrow rerun never relabels older entries');
});

test('the paired comparison is a one-sided Fisher exact test (FD-011)', () => {
  const p = (a, n, b, m) => Number(worseByChance({ passes: a, runs: n }, { passes: b, runs: m }).toFixed(4));
  assert.equal(p(5, 10, 6, 10), 0.5);
  assert.equal(p(2, 10, 9, 10), 0.0027);
  assert.equal(p(0, 8, 5, 5), 0.0008);
  assert.ok(p(9, 10, 2, 10) > 0.99, 'a base that does worse never counts against the change');
});

test('a record that does not say which model and CLI made it is refused (FD-011)', () => {
  const skills = { 'unit-test-design': 'Use when writing or changing a unit test.', 'writing-migrations': 'Use when writing a migration.' };
  const after = repositoryVersion({ skills });
  const { runner: _, ...anonymous } = recordFor(after);
  assert.match(checkEvals(repositoryVersion(), repositoryVersion({ skills, record: anonymous })).join('\n'), /does not say which model and CLI made it/);
});
