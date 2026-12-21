import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caseHash, checkEvals, descriptionsHash, evalsNeeded, judge, tally } from '../../tools/skill-evals.mjs';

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

test('a case may not start failing, but one that already failed does not block (FD-008)', () => {
  const skills = { 'unit-test-design': 'Use when writing or changing a unit test.', 'writing-migrations': 'Use when writing a migration.' };
  const after = repositoryVersion({ skills });
  const broken = recordFor(after, { 'mg-1': { passes: 1, got: ['schema-design'] } });
  assert.match(checkEvals(repositoryVersion(), repositoryVersion({ skills, record: broken })).join('\n'), /mg-1: picked schema-design instead of writing-migrations in 2 of 3 runs; reword the descriptions/);
  const alreadyFailing = repositoryVersion({ record: recordFor(repositoryVersion(), { 'mg-1': { passes: 0 } }) });
  assert.deepEqual(checkEvals(alreadyFailing, repositoryVersion({ skills, record: broken })), []);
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
  assert.deepEqual(judge({ type: 'result', subtype: 'success', is_error: false, result: 'No, keep the id.' }), { invoked: 'none', note: 'result' });
  assert.deepEqual(judge({ type: 'result', subtype: 'error_max_turns', is_error: true }), { invoked: 'none', note: 'result' }, 'it kept searching instead of loading a skill');
  for (const outage of [
    { type: 'result', subtype: 'success', is_error: true, result: 'Claude AI usage limit reached' },
    { type: 'result', subtype: 'error_during_execution', is_error: true },
    { type: 'result', subtype: 'success', is_error: false, result: 'API Error: 529 overloaded' },
  ])
    assert.equal(judge(outage).note, 'error', JSON.stringify(outage));

  const expect = ['none'];
  const runs = [{ invoked: 'none', note: 'result' }, { invoked: null, note: 'error' }, { invoked: null, note: 'timeout' }, { invoked: 'none', note: 'result' }];
  assert.deepEqual(tally(runs, expect), { runs: 2, passes: 2, errors: 2, got: ['none'] });
  assert.deepEqual(tally([{ invoked: 'x', note: 'skill' }, { invoked: null, note: 'closed' }], ['x']), { runs: 1, passes: 1, errors: 1, got: ['x'] });
});
