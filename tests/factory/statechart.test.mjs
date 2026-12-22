import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { CHART, statechart } from '../../tools/factory/statechart.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BLUEPRINT = {
  'x-local': { loopLimit: 2 },
  blueprint: {
    start: { to: 'plan' },
    stages: {
      plan: { gates: { founder_plan: { when: 'An open question.' } }, to: [{ stage: 'build', when: 'Approved.', 'x-local': { outcome: 'pass' } }] },
      build: { to: [{ stage: 'plan', when: 'A | in the rule.', 'x-local': { outcome: 'fail' } }, { stage: 'end', when: 'Built.', 'x-local': { outcome: 'pass' } }] },
    },
  },
};

describe('factory state chart (FD-009)', () => {
  it('draws every stage, edge, outcome and founder gate of the blueprint', () => {
    const page = statechart(BLUEPRINT);
    for (const line of ['  state "plan (founder gate)" as plan', '  [*] --> plan', '  plan --> build : pass', '  build --> plan : fail', '  build --> [*] : pass'])
      assert.ok(page.includes(`${line}\n`), line);
    assert.match(page, /\| build \| fail \| plan \| A \\\| in the rule\. \|/);
    assert.match(page, /\| plan \| founder_plan \| An open question\. \|/);
    assert.match(page, /counts against `loopLimit` \(2\)/);
  });

  it('the committed chart is the real blueprint, and an edited edge makes the check fail', () => {
    const factory = parse(readFileSync(path.join(ROOT, 'factory/factory.yaml'), 'utf8'));
    assert.equal(readFileSync(path.join(ROOT, CHART), 'utf8').replace(/\r\n/g, '\n'), statechart(factory), 'run node tools/factory/statechart.mjs --write');
    factory.blueprint.stages.verify.to[1].stage = 'merge';
    assert.notEqual(statechart(factory), readFileSync(path.join(ROOT, CHART), 'utf8').replace(/\r\n/g, '\n'));
    const out = spawnSync(process.execPath, ['tools/factory/statechart.mjs'], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(out.status, 0, out.stderr);
  });
});
