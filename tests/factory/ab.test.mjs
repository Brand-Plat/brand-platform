// tools/factory/ab.mjs: the blind A/B test of a stage's instructions (factory/decisions/FD-025.md)
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { blind, cellsOf, chanceOf, decide, formatResults, judgePrompt, leaveOut, mayStart, readExperiment, readJudgement } from '../../tools/factory/ab.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const commit = (c) => c.repeat(40);
const valid = (change = {}) => ({
  question: 'does it help?',
  stage: 'review',
  agent: { harness: 'claude-code', model: 'm', effort: 'high' },
  judge: { harness: 'codex', model: 'm', effort: 'medium' },
  repeat: 2,
  capUsd: 50,
  launchUsd: 5,
  without: ['the text'],
  cases: ['a', 'b', 'c'].map((c) => ({ task: `T0-${c}`, commit: commit(c), base: commit('0'), faults: [{ id: 'one', what: 'first' }, { id: 'two', what: 'second' }] })),
  ...change,
});
const read = (change) => readExperiment(stringify(valid(change)));

describe('an experiment', () => {
  for (const file of readdirSync(path.join(ROOT, 'tools/factory/experiments'))) {
    it(`FD-025: ${file} is valid, and names text its stage has once`, () => {
      const experiment = readExperiment(readFileSync(path.join(ROOT, 'tools/factory/experiments', file), 'utf8'));
      // a finished test may have removed the text it tested, and then says so (FD-025)
      if (experiment.result) return;
      const stage = readFileSync(path.join(ROOT, 'factory/stages', `${experiment.stage}.md`), 'utf8').replace(/\r\n/g, '\n');
      assert.ok(leaveOut(stage, experiment.without).length < stage.length);
    });
  }

  it('FD-025: a valid one is read', () => assert.equal(read().cases.length, 3));

  for (const [what, change, problem] of [
    ['a stage that gives no verdict', { stage: 'implement' }, /stage is not one of/],
    ['no cap', { capUsd: 0 }, /capUsd/],
    ['no text to leave out', { without: [] }, /without lists no text/],
    ['a short commit', { cases: [{ ...valid().cases[0], commit: 'abc' }] }, /not full commits/],
    ['a case without a known fault', { cases: [{ ...valid().cases[0], faults: [] }] }, /no known fault/],
    ['two faults with one id', { cases: [{ ...valid().cases[0], faults: [{ id: 'x', what: 'a' }, { id: 'x', what: 'b' }] }] }, /two faults have one id/],
    ['too few pairs to be won', { repeat: 1 }, /3 pairs are too few/],
  ]) {
    it(`FD-025: ${what} is refused`, () => assert.throws(() => read(change), problem));
  }
});

describe('the two sets of instructions', () => {
  it('FD-025: the text under test is left out and nothing else', () => assert.equal(leaveOut('a. the text b.', [' the text']), 'a. b.'));

  for (const text of ['nothing here', 'the text, the text']) {
    it(`FD-025: a text that is not there exactly once is refused: ${text}`, () => assert.throws(() => leaveOut(text, ['the text']), /has to be there once/));
  }

  it('FD-025: every case is reviewed as often with the text as without it', () => {
    const cells = cellsOf(valid(), 'seed');
    assert.equal(cells.length, 12);
    for (const arm of ['with', 'without']) assert.equal(cells.filter((c) => c.arm === arm).length, 6);
    assert.equal(new Set(cells.map((c) => c.id)).size, 12);
  });

  it('FD-025: the order is the same for the same experiment and another for another', () => {
    const order = (seed) => cellsOf(valid(), seed).map((c) => `${c.task}${c.arm}${c.n}`);
    assert.deepEqual(order('x'), order('x'));
    assert.notDeepEqual(order('x'), order('y'));
  });
});

describe('the cap', () => {
  it('FD-025: a review starts only when it and those running could not pass the cap', () => {
    assert.equal(mayStart({ spentUsd: 40, running: 1, launchUsd: 5, capUsd: 50 }), true);
    assert.equal(mayStart({ spentUsd: 40.01, running: 1, launchUsd: 5, capUsd: 50 }), false);
  });
});

describe('the judge', () => {
  const faults = [{ id: 'one', what: 'first' }, { id: 'two', what: 'second' }];

  it('FD-025: is not told which instructions a report followed', () => {
    const prompt = judgePrompt('I ran `pnpm run factory:try` (FD-022), node tools/factory/try.mjs.', faults);
    assert.doesNotMatch(prompt, /FD-0|factory:try|try\.mjs|\bwithout it\b|experiment/);
    assert.match(prompt, /- two: second/);
  });

  it('FD-025: what the report found stays as it was written', () => assert.equal(blind('B1: compare.mjs:12 accepts null'), 'B1: compare.mjs:12 accepts null'));

  it('FD-025: its answer is read for every fault', () => assert.deepEqual(readJudgement('- `one`: blocking - "x"\ntwo: missed -', faults), { one: 'blocking', two: 'missed' }));

  for (const [what, answer] of [['left out', 'one: note'], ['answered twice', 'one: note\ntwo: note\ntwo: missed'], ['answered with another word', 'one: note\ntwo: maybe']]) {
    it(`FD-025: a fault ${what} is an error, not a miss`, () => assert.throws(() => readJudgement(answer, faults), /the judge answered \d times for two/));
  }
});

describe('the decision', () => {
  const experiment = valid();
  const results = (withText, without) =>
    experiment.cases.flatMap((c) =>
      [1, 2].flatMap((n) => [
        { task: c.task, arm: 'with', n, costUsd: 2, turns: 10, found: withText },
        { task: c.task, arm: 'without', n, costUsd: 1, turns: 5, found: without },
      ]),
    );
  const found = (one, two) => ({ one, two });

  it('FD-025: the chance counts every way the pairs could have come out', () => {
    assert.equal(chanceOf([1, 1, 1]), 1 / 8);
    assert.equal(chanceOf([1, 1, -1]), 4 / 8);
    assert.equal(chanceOf([0, 0]), 1);
  });

  it('FD-025: the text stays when every pair favours it', () => assert.equal(decide(experiment, results(found('blocking', 'missed'), found('missed', 'missed'))).decision, 'keep'));

  it('FD-025: no difference removes it', () => assert.equal(decide(experiment, results(found('blocking', 'missed'), found('blocking', 'missed'))).decision, 'remove'));

  it('FD-025: a worse result removes it', () => assert.equal(decide(experiment, results(found('missed', 'missed'), found('blocking', 'missed'))).decision, 'remove'));

  it('FD-025: a fault that is only a note did not send the change back', () => {
    const d = decide(experiment, results(found('note', 'missed'), found('missed', 'missed')));
    assert.equal(d.decision, 'remove');
    assert.deepEqual([d.arms.with.blocking, d.arms.with.named, d.arms.with.known], [0, 6, 12]);
  });

  it('FD-025: nothing is decided while a review or its judgement is missing', () => {
    const all = results(found('blocking', 'blocking'), found('missed', 'missed'));
    const unjudged = all.map((r, i) => (i === 0 ? { ...r, found: undefined } : r));
    for (const some of [all.slice(1), unjudged]) {
      const d = decide(experiment, some);
      assert.deepEqual([d.decision, d.missing, d.chance], ['open', 1, undefined]);
      assert.match(formatResults(d), /no decision: 1 pairs are not complete/);
    }
  });

  it('FD-025: the report gives both sides and the chance', () => {
    const text = formatResults(decide(experiment, results(found('blocking', 'note'), found('missed', 'missed'))));
    assert.match(text, /with the text \| 6 \| 6\/12 \| 12\/12 \| \$12\.00 \| 60/);
    assert.match(text, /0\.016/);
  });
});
