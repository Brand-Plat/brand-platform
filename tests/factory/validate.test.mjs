// Each test breaks one rule of the factory validator (tools/factory/validate.mjs, gate G-067) on a copy of the real
// factory and expects the problem it reports. The first test checks that the real factory is valid.
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { validate } from '../../tools/factory/validate.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
// files outside factory/ that the factory refers to; only their existence matters
const REFERENCED = ['.claude/settings.json', '.codex/hooks.json', '.agents/hooks.json', 'docs/product/tasks.yaml', 'docs/testing/quality-gates.yaml', '.github/CODEOWNERS'];

function withFactory(change) {
  const dir = mkdtempSync(join(tmpdir(), 'factory-'));
  try {
    cpSync(join(ROOT, 'factory'), join(dir, 'factory'), { recursive: true });
    for (const file of REFERENCED) {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      writeFileSync(join(dir, file), '');
    }
    mkdirSync(join(dir, '.claude/skills'), { recursive: true });
    writeFileSync(join(dir, '.gitignore'), '.factory/runs/\n');
    change?.(dir);
    return validate(dir).problems;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function edit(dir, file, from, to) {
  const path = join(dir, file);
  const text = readFileSync(path, 'utf8');
  assert.ok(text.includes(from), `${file} does not contain ${from}`);
  writeFileSync(path, text.replace(from, to));
}

function expect(problems, pattern) {
  assert.ok(problems.some((p) => pattern.test(p)), `expected ${pattern} in:\n${problems.join('\n') || '(no problems)'}`);
}

const FACTORY = 'factory/factory.yaml';

test('the real factory is valid', () => {
  assert.deepEqual(validate(ROOT).problems, []);
  assert.deepEqual(withFactory(), [], 'the fixture copy is valid before any change');
});

test('the vendored spec files are exactly the recorded ones', () => {
  expect(withFactory((d) => edit(d, 'factory/schemas/0.2.0/worker.schema.json', '"workerRole"', '"workerRole" ')), /worker\.schema\.json: differs from the spec's file/);
  expect(withFactory((d) => writeFileSync(join(d, 'factory/schemas/0.2.0/extra.schema.json'), '{}')), /extra\.schema\.json: not in SOURCE\.md/);
  expect(withFactory((d) => rmSync(join(d, 'factory/schemas/0.2.0/webhook.schema.json'))), /webhook\.schema\.json: listed in SOURCE\.md but missing/);
});

test('the files must match the spec schemas', () => {
  expect(withFactory((d) => edit(d, FACTORY, 'schemaVersion: "0.2.0"', 'schemaVersion: "0.1"')), /factory\.yaml: \/schemaVersion must be equal to constant/);
  expect(withFactory((d) => edit(d, 'factory/workers/planner/worker.md', 'workerRole: spec', 'workerRole: spec\nskills: [x]')), /planner\/worker\.md: \/ must NOT have additional properties \(skills\)/);
  expect(withFactory((d) => writeFileSync(join(d, 'factory/runners/linux.yaml'), 'platform:\n  os: linux\n')), /runners\/linux\.yaml: \/platform must have required property 'linux'/);
});

test('YAML must be one mapping with no duplicate keys, and front matter must open the file', () => {
  expect(withFactory((d) => edit(d, FACTORY, 'name: brand-platform', 'name: brand-platform\nname: other')), /factory\.yaml: Map keys must be unique/);
  expect(withFactory((d) => edit(d, 'factory/workers/merger/worker.md', '---\nworkerRole', 'Merger\n---\nworkerRole')), /merger\/worker\.md: must start with --- front matter/);
  // CRLF line endings are normalised, not an error
  assert.deepEqual(withFactory((d) => {
    const file = join(d, 'factory/workers/merger/worker.md');
    writeFileSync(file, readFileSync(file, 'utf8').replace(/\n/g, '\r\n'));
  }), []);
});

test('exactly one foreman, and the blueprint belongs to it', () => {
  expect(withFactory((d) => edit(d, 'factory/workers/planner/worker.md', 'workerRole: spec', 'workerRole: foreman')), /exactly one worker must have workerRole: foreman, found 2/);
  expect(withFactory((d) => edit(d, FACTORY, 'blueprint:\n  worker: foreman', 'blueprint:\n  worker: planner')), /\/blueprint\/worker must be the foreman \(foreman\), not planner/);
});

test('stages name real workers, siblings and prompt files', () => {
  expect(withFactory((d) => edit(d, FACTORY, 'worker: implementer', 'worker: builder')), /\/stages\/implement\/worker: no worker factory\/workers\/builder\/worker\.md/);
  expect(withFactory((d) => edit(d, FACTORY, '      to: verify', '      to: verfy')), /\/stages\/implement\/to names verfy, which is not a sibling stage or end/);
  expect(withFactory((d) => edit(d, FACTORY, 'file: stages/merge.md', 'file: stages/missing.md')), /prompt\/file: factory\/stages\/missing\.md does not exist/);
  expect(withFactory((d) => edit(d, FACTORY, 'file: stages/merge.md', 'file: ../README.md')), /prompt\/file must be a forward-slash path inside factory\/$/);
  expect(withFactory((d) => writeFileSync(join(d, 'factory/stages/spare.md'), '# spare\n')), /factory\/stages\/spare\.md: no stage uses this prompt/);
});

test('start leads to a stage, every stage is reachable and end can be reached', () => {
  expect(withFactory((d) => edit(d, FACTORY, '  start:\n    to: plan', '  start:\n    to: end')), /\/blueprint\/start\/to must name a stage, not end/);
  expect(withFactory((d) => edit(d, FACTORY, '      to: end', '      to: handoff')), /\/blueprint: end is not reachable from start/);
  expect(withFactory((d) => edit(d, FACTORY, '        - stage: audit-tests\n          when: Every gate passed.', '        - stage: review\n          when: Every gate passed.')), /\/stages\/audit-tests is not reachable from start/);
});

test('every conditional edge carries one distinct recorded outcome', () => {
  expect(withFactory((d) => edit(d, FACTORY, '          when: Any gate failed.\n          x-local: { outcome: fail }', '          when: Any gate failed.')), /\/stages\/verify\/to\/0: a conditional edge needs x-local\.outcome/);
  expect(withFactory((d) => edit(d, FACTORY, '          when: Every gate passed.\n          x-local: { outcome: pass }', '          when: Every gate passed.\n          x-local: { outcome: fail }')), /\/stages\/verify\/to\/1: outcome fail appears twice/);
  expect(withFactory((d) => edit(d, FACTORY, '          x-local: { outcome: fail }', '          x-local: { outcome: maybe }')), /x-local: \/outcome must be equal to one of the allowed values/);
});

test('workers are used, unspawnable under a blueprint, and on declared runners', () => {
  expect(withFactory((d) => cpSync(join(d, 'factory/workers/merger'), join(d, 'factory/workers/spare'), { recursive: true })), /workers\/spare\/worker\.md: no blueprint stage uses this worker/);
  expect(withFactory((d) => edit(d, 'factory/workers/planner/worker.md', 'workerRole: spec', 'workerRole: spec\nspawnableBy: []')), /planner\/worker\.md: spawnableBy must not be declared when a blueprint exists/);
  expect(withFactory((d) => edit(d, FACTORY, 'runner: local-windows', 'runner: local-mac')), /\/workerDefaults\/runner: no factory\/runners\/local-mac\.yaml/);
  expect(withFactory((d) => writeFileSync(join(d, 'factory/workers/planner/worker.md'), '---\nworkerRole: spec\n---\n\n')), /planner\/worker\.md: the body is the worker's system prompt and must not be empty/);
});

test('scorers have unique names, real stages, and passing and failing labels', () => {
  expect(withFactory((d) => edit(d, 'factory/scorers/review-quality/scorer.md', 'name: Review quality', 'name: Plan quality')), /scorer name Plan quality is used twice/);
  expect(withFactory((d) => edit(d, 'factory/scorers/plan-quality/scorer.md', 'stages: [plan]', 'stages: [planning]')), /plan-quality\/scorer\.md: stage planning is not in the blueprint/);
  expect(withFactory((d) => edit(d, 'factory/scorers/plan-quality/scorer.md', 'passingScore: 1', 'passingScore: 0')), /needs at least one passing and one failing label for passingScore 0/);
});

test('automations target a real stage', () => {
  expect(withFactory((d) => {
    mkdirSync(join(d, 'factory/automations/nightly'), { recursive: true });
    writeFileSync(join(d, 'factory/automations/nightly/automation.md'), '---\nstage: nightly-sweep\ntriggers:\n  - provider: schedule\n    event: cron_fired\n    schedule: { cron: "0 1 * * *" }\n---\nRun the sweep.\n');
  }), /automations\/nightly\/automation\.md: stage nightly-sweep is not in the blueprint/);
});

test('every harness runs the agent guard through a supported, strict hook source', () => {
  expect(withFactory((d) => edit(d, FACTORY, 'format: codex', 'format: cursor')), /\/hooks\/1: format cursor is not supported/);
  expect(withFactory((d) => edit(d, FACTORY, 'path: .codex', 'path: .codex-old')), /\/hooks\/1: format codex reads \.codex\/hooks\.json, so path must be \.codex/);
  expect(withFactory((d) => rmSync(join(d, '.agents/hooks.json'))), /\/hooks\/2: \.agents\/hooks\.json does not exist/);
  expect(withFactory((d) => edit(d, FACTORY, '    path: .claude\n    repository: { owner: Inactionisaslowdeath, name: brand-platform }\n    strict: true', '    path: .claude\n    repository: { owner: Inactionisaslowdeath, name: brand-platform }\n    strict: false')), /\/hooks\/0: strict must be true/);
});

test('x-local settings are checked and point at real files', () => {
  expect(withFactory((d) => edit(d, FACTORY, 'loopLimit: 3', 'loopLimit: 0')), /\/ x-local: \/loopLimit must be >= 1/);
  expect(withFactory((d) => edit(d, FACTORY, 'loopLimit: 3', 'loopLimit: 3\n  retries: 2')), /x-local: \/ must NOT have additional properties \(retries\)/);
  expect(withFactory((d) => edit(d, FACTORY, 'deterministic: true\n        gates:', 'deterministic: yes-please\n        gates:')), /\/stages\/verify x-local: \/deterministic must be boolean/);
  expect(withFactory((d) => rmSync(join(d, '.github/CODEOWNERS'))), /\/x-local\/sensitivePaths: \.github\/CODEOWNERS does not exist/);
  expect(withFactory((d) => writeFileSync(join(d, '.gitignore'), 'node_modules/\n')), /\/x-local\/runRecords: \.factory\/runs must be listed in \.gitignore/);
  expect(withFactory((d) => edit(d, FACTORY, '    type: claude-code\n    model: claude-opus-5-5', '    type: pi\n    model: claude-opus-5-5')), /\/workerDefaults\/harness\/type pi has no entry in \/x-local\/harnesses/);
});

test('the factory directory holds only the spec layout and no symbolic links', (t) => {
  expect(withFactory((d) => writeFileSync(join(d, 'factory/notes.txt'), 'x')), /factory\/notes\.txt: not part of the factory layout/);
  let linked = true;
  const problems = withFactory((d) => {
    try {
      symlinkSync(join(d, 'factory/stages'), join(d, 'factory/workers/merger/linked'), 'junction');
    } catch {
      linked = false;
    }
  });
  if (!linked) return t.skip('this machine cannot create a link');
  expect(problems, /workers\/merger\/linked: symbolic links are not followed/);
});
