// Each test breaks rules of the factory validator (tools/factory/validate.mjs, gate G-067) on a copy of the real
// factory and expects the problem each one reports. The first test checks that the real factory is valid.
// tools/factory/mutate.mjs removes each rule from the validator in turn and requires one of these tests to fail.
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { validate } from '../../tools/factory/validate.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const COPIED = ['docs/testing/gates'];
const CREATED = ['.claude/settings.json', '.codex/hooks.json', '.agents/hooks.json', 'docs/product/tasks/README.md', '.github/CODEOWNERS'];
const FACTORY = 'factory/factory.yaml';
const REPO = 'repository: { owner: Brand-Plat, name: brand-platform }';

// One copy serves every fixture, and what a fixture changed is put back after it (FD-023): copying about 140 small files
// for each one took three quarters of the time of these tests on Windows.
const COPY = mkdtempSync(join(tmpdir(), 'factory-'));
process.on('exit', () => rmSync(COPY, { recursive: true, force: true }));
cpSync(join(ROOT, 'factory'), join(COPY, 'factory'), { recursive: true });
for (const file of [...COPIED, ...CREATED]) {
  mkdirSync(dirname(join(COPY, file)), { recursive: true });
  if (COPIED.includes(file)) cpSync(join(ROOT, file), join(COPY, file), { recursive: true });
  else writeFileSync(join(COPY, file), '');
}
mkdirSync(join(COPY, '.claude/skills'), { recursive: true });
writeFileSync(join(COPY, '.gitignore'), '.factory/runs/\n');

/** Every path in the copy, a folder before what it holds: the text of a file, null for a folder, 'link' for a link (FD-023). */
function contents(folder = '', found = new Map()) {
  for (const entry of readdirSync(join(COPY, folder), { withFileTypes: true })) {
    const rel = join(folder, entry.name);
    if (entry.isSymbolicLink()) found.set(rel, 'link');
    else if (entry.isDirectory()) contents(rel, found.set(rel, null));
    else found.set(rel, readFileSync(join(COPY, rel)).toString('latin1'));
  }
  return found;
}
const ORIGINAL = contents();

function putBack() {
  const now = contents();
  for (const [rel, text] of now) if (text !== ORIGINAL.get(rel)) rmSync(join(COPY, rel), { recursive: true, force: true });
  for (const [rel, text] of ORIGINAL) {
    if (now.get(rel) === text) continue;
    if (text === null) mkdirSync(join(COPY, rel), { recursive: true });
    else writeFileSync(join(COPY, rel), text, 'latin1');
  }
}

function withFactory(change) {
  try {
    change?.(COPY);
    return validate(COPY).problems;
  } finally {
    putBack();
  }
}

function edit(dir, file, from, to) {
  const full = join(dir, file);
  const text = readFileSync(full, 'utf8');
  assert.ok(text.includes(from), `${file} does not contain ${from}`);
  writeFileSync(full, text.replace(from, to));
}

function put(dir, file, text) {
  mkdirSync(dirname(join(dir, file)), { recursive: true });
  writeFileSync(join(dir, file), text);
}

function expect(problems, ...patterns) {
  for (const pattern of patterns) assert.ok(problems.some((p) => pattern.test(p)), `expected ${pattern} in:\n${problems.join('\n') || '(no problems)'}`);
}

const worker = (front, body = 'Do the work.') => `---\n${front}\n---\n${body}\n`;

test('the real factory is valid', () => {
  assert.deepEqual(validate(ROOT).problems, []);
  assert.deepEqual(withFactory(), [], 'the fixture copy is valid before any change');
});

test('what a fixture changed is put back before the next one (FD-023)', () => {
  edit(COPY, FACTORY, 'name: brand-platform', 'name: other');
  put(COPY, 'factory/new/a.txt', 'x');
  rmSync(join(COPY, 'docs/testing/gates'), { recursive: true });
  put(COPY, 'docs/testing/gates', 'a file where a folder was');
  rmSync(join(COPY, '.gitignore'));
  put(COPY, '.gitignore/a.txt', 'a folder where a file was');
  rmSync(join(COPY, '.codex/hooks.json'));
  putBack();
  assert.deepEqual(contents(), ORIGINAL);
});

test('the vendored spec files are exactly the recorded ones', () => {
  expect(withFactory((d) => edit(d, 'factory/schemas/0.2.0/worker.schema.json', '"workerRole"', '"workerRole" ')), /worker\.schema\.json: differs from the spec's file/);
  expect(withFactory((d) => put(d, 'factory/schemas/0.2.0/extra.schema.json', '{}')), /extra\.schema\.json: not in SOURCE\.md/);
  expect(withFactory((d) => rmSync(join(d, 'factory/schemas/0.2.0/webhook.schema.json'))), /webhook\.schema\.json: listed in SOURCE\.md but missing/);
  expect(withFactory((d) => rmSync(join(d, 'factory/schemas/0.2.0/SOURCE.md'))), /SOURCE\.md: missing; it records the SHA-256/);
  expect(withFactory((d) => put(d, 'factory/schemas/x-local.schema.json', '{')), /factory\/schemas\/0\.2\.0: the schemas cannot be loaded/);
});

test('a factory has one factory.yaml holding one mapping without duplicate keys', () => {
  expect(withFactory((d) => rmSync(join(d, FACTORY))), /factory\.yaml: missing; a factory has exactly one factory\.yaml/);
  expect(withFactory((d) => put(d, FACTORY, '- plan\n- build\n')), /factory\.yaml: must be a single YAML mapping/);
  expect(withFactory((d) => edit(d, FACTORY, 'name: brand-platform', 'name: brand-platform\nname: other')), /factory\.yaml: Map keys must be unique/);
});

test('the factory directory holds only the layout this runtime runs, and no links', (t) => {
  expect(
    withFactory((d) => {
      put(d, 'factory/notes.txt', 'x');
      put(d, 'factory/runners/spare.yml', 'platform: { os: windows }\n');
      put(d, 'factory/workers/rogue.md', 'x');
      put(d, 'factory/webhooks/github.yaml', 'secretName: X\n');
      put(d, 'factory/benchmarks/suite/suite.yaml', 'name: x\n');
      put(d, 'factory/skills/x/SKILL.md', 'x');
      put(d, 'factory/workers/planner/skills/x/SKILL.md', 'x');
      put(d, 'factory/imports/acme.yaml', 'source: { type: github, owner: acme, repo: factory-components }\n');
      put(d, 'factory/workers/@acme/planner/worker.md', worker('workerRole: spec'));
      put(d, 'factory/runners/@acme/linux.yaml', 'platform: { os: linux }\n');
    }),
    /factory\/notes\.txt: not part of the factory layout/,
    /factory\/runners\/spare\.yml: not part of the factory layout/,
    /factory\/workers\/rogue\.md: not part of the factory layout/,
    /factory\/webhooks\/github\.yaml: webhooks are not supported by this runtime/,
    /factory\/benchmarks\/suite\/suite\.yaml: benchmarks are not supported by this runtime/,
    /factory\/skills\/x\/SKILL\.md: factory-level skills/,
    /factory\/workers\/planner\/skills\/x\/SKILL\.md: worker-scoped skills are not supported/,
    // spec commit 131a6e0: shared Factory components, which this runtime cannot resolve (T0-150)
    /factory\/imports\/acme\.yaml: shared Factory component imports are not supported by this runtime/,
    /factory\/workers\/@acme\/planner\/worker\.md: shared Factory component overrides are not supported by this runtime/,
    /factory\/runners\/@acme\/linux\.yaml: shared Factory component overrides are not supported by this runtime/,
  );
  expect(withFactory((d) => mkdirSync(join(d, 'factory/workers/ghost'))), /factory\/workers\/ghost\/worker\.md: missing/);
  let linked = true;
  const problems = withFactory((d) => {
    try {
      symlinkSync(join(d, 'factory/stages'), join(d, 'factory/workers/planner/linked'), 'junction');
    } catch {
      linked = false;
    }
  });
  if (!linked) return t.skip('this machine cannot create a link');
  expect(problems, /workers\/planner\/linked: symbolic links are not followed/);
});

test('front matter opens the file and closes on a line of its own', () => {
  expect(withFactory((d) => edit(d, 'factory/workers/planner/worker.md', '---\nworkerRole', 'Planner\n---\nworkerRole')), /planner\/worker\.md: must start with a --- line/);
  expect(withFactory((d) => put(d, 'factory/workers/planner/worker.md', '---\nworkerRole: spec\ndescription: plan---\nPlan the task.\n')), /planner\/worker\.md: must start with a --- line and close its front matter/);
  expect(withFactory((d) => put(d, 'factory/workers/planner/worker.md', worker('workerRole: spec', ''))), /planner\/worker\.md: the body must not be empty/);
  expect(withFactory((d) => put(d, 'factory/scorers/plan-quality/scorer.md', readFileSync(join(ROOT, 'factory/scorers/plan-quality/scorer.md'), 'utf8').replace(/\n---\n[^]*$/, '\n---\n'))), /plan-quality\/scorer\.md: the body must not be empty/);
  assert.deepEqual(
    withFactory((d) => {
      const file = join(d, 'factory/workers/planner/worker.md');
      writeFileSync(file, readFileSync(file, 'utf8').replace(/\n/g, '\r\n'));
    }),
    [],
    'CRLF line endings are normalised',
  );
});

test('the files match the spec schemas', () => {
  expect(withFactory((d) => edit(d, FACTORY, 'schemaVersion: "0.2.0"', 'schemaVersion: "0.1"')), /factory\.yaml: \/schemaVersion must be equal to constant/);
  expect(withFactory((d) => edit(d, 'factory/workers/planner/worker.md', 'workerRole: spec', 'workerRole: spec\nskills: [x]')), /planner\/worker\.md: \/ must NOT have additional properties \(skills\)/);
  expect(withFactory((d) => put(d, 'factory/runners/linux.yaml', 'platform:\n  os: linux\n')), /runners\/linux\.yaml: \/platform must have required property 'linux'/);
});

test('extension keys are x-local only, only where defined, and valid there', () => {
  expect(withFactory((d) => edit(d, FACTORY, 'x-local:\n  skills:', 'x-warp: {}\nx-local:\n  skills:')), /factory\.yaml: \/: x-warp is not used by this runtime/);
  expect(withFactory((d) => edit(d, 'factory/workers/planner/worker.md', 'workerRole: spec', 'workerRole: spec\nx-local: { anything: 1 }')), /planner\/worker\.md: \/: x-local is not defined here/);
  expect(withFactory((d) => edit(d, FACTORY, 'blueprint:\n  worker: foreman', 'blueprint:\n  x-local: { loopLimit: 9 }\n  worker: foreman')), /factory\.yaml: \/blueprint: x-local is not defined here/);
  expect(withFactory((d) => edit(d, FACTORY, `    path: .codex\n    ${REPO}`, `    path: .codex\n    x-local: { a: 1 }\n    ${REPO}`)), /factory\.yaml: \/hooks\/1: x-local is not defined here/);
  // T0-151: the builder either resumes its session or starts fresh, and nothing else
  expect(withFactory((d) => edit(d, FACTORY, 'builderSession: resume', 'builderSession: forever')), /factory\.yaml \/ x-local: \/builderSession must be equal to one of the allowed values/);
  expect(withFactory((d) => edit(d, 'factory/runners/local-windows.yaml', 'worktreeRoot:', 'colour: blue\n  worktreeRoot:')), /local-windows\.yaml \/ x-local: \/ must NOT have additional properties \(colour\)/);
  expect(withFactory((d) => edit(d, FACTORY, 'loopLimit: 3', 'loopLimit: 0')), /\/ x-local: \/loopLimit must be >= 1/);
  expect(withFactory((d) => edit(d, FACTORY, 'deterministic: true\n        gates:', 'deterministic: yes-please\n        gates:')), /\/stages\/verify x-local: \/deterministic must be boolean/);
  expect(withFactory((d) => edit(d, FACTORY, '          x-local: { outcome: fail }', '          x-local: { outcome: maybe }')), /x-local: \/outcome must be equal to one of the allowed values/);
  expect(withFactory((d) => edit(d, FACTORY, 'opensWhen: [codeowners], paths: changed', 'opensWhen: [always], paths: changed')), /gates\/founder_merge x-local: \/opensWhen\/0 must be equal to one of the allowed values/);
});

test('the blueprint belongs to the foreman and its stages name real workers, siblings and prompts', () => {
  expect(withFactory((d) => edit(d, FACTORY, 'blueprint:\n', 'unused:\n')), /factory\.yaml: \/blueprint is required/);
  expect(withFactory((d) => edit(d, FACTORY, 'blueprint:\n  worker: foreman', 'blueprint:\n  worker: planner')), /\/blueprint\/worker must be the foreman \(foreman\), not planner/);
  expect(withFactory((d) => edit(d, FACTORY, 'worker: implementer', 'worker: builder')), /\/stages\/implement\/worker: no worker factory\/workers\/builder\/worker\.md/);
  expect(withFactory((d) => edit(d, FACTORY, '      to: end', '      to: ned')), /\/stages\/handoff\/to names ned, which is not a sibling stage or end/);
  expect(withFactory((d) => edit(d, FACTORY, '        - stage: verify\n          when: The attempt left', '        - stage: verfy\n          when: The attempt left')), /\/stages\/implement\/to names verfy, which is not a sibling stage or end/);
  expect(withFactory((d) => edit(d, FACTORY, 'file: stages/merge.md', 'file: stages/missing.md')), /prompt\/file: factory\/stages\/missing\.md is not a file/);
  expect(withFactory((d) => edit(d, FACTORY, 'file: stages/merge.md', 'file: ../README.md')), /prompt\/file must be a forward-slash path inside factory\/$/);
  expect(withFactory((d) => edit(d, FACTORY, 'file: stages/merge.md', 'file: stages\\merge.md')), /prompt\/file must be a forward-slash path inside factory\/$/);
  expect(withFactory((d) => edit(d, FACTORY, 'file: stages/merge.md', 'file: stages')), /prompt\/file: factory\/stages is not a file/);
  assert.deepEqual(withFactory((d) => edit(d, FACTORY, 'file: stages/merge.md', 'file: ./stages/merge.md')), [], 'an equivalent path names the same prompt');
  expect(withFactory((d) => put(d, 'factory/stages/spare.md', '# spare\n')), /factory\/stages\/spare\.md: no stage uses this prompt/);
});

test('nested scopes keep names unique and never staff the foreman', () => {
  const nested = (scopeWorker, inner) => (d) => {
    edit(d, FACTORY, '      prompt:\n        file: stages/handoff.md\n', `      start: { to: ${inner} }\n      stages:\n        ${inner}:\n          worker: implementer\n          prompt: Wrap up.\n          to: end\n`);
    edit(d, FACTORY, '      worker: foreman\n      description: The runtime checks the Definition of Done', `      worker: ${scopeWorker}\n      description: The runtime checks the Definition of Done`);
  };
  expect(withFactory(nested('foreman', 'wrapup')), /\/blueprint\/stages\/handoff: the foreman cannot staff a nested scope/);
  expect(withFactory(nested('implementer', 'plan')), /\/blueprint\/stages\/handoff\/stages\/plan: stage names must be unique across the blueprint/);
  const inner = (worker) => (d) => {
    nested('implementer', 'wrapup')(d);
    edit(d, FACTORY, '        wrapup:\n          worker: implementer', `        wrapup:\n          worker: ${worker}\n          start: { to: deep }\n          stages:\n            deep:\n              worker: test-auditor\n              prompt: Check.\n              to: end`);
  };
  expect(withFactory(inner('implementer')), /\/stages\/handoff\/stages\/wrapup: worker implementer already staffs a scope above; containment must be acyclic/);
  expect(
    withFactory((d) => {
      nested('implementer', 'wrapup')(d);
      edit(d, FACTORY, '        wrapup:\n          worker: implementer', '        wrapup:\n          worker: foreman');
    }),
    /\/stages\/handoff\/stages\/wrapup: the foreman cannot be staffed inside a nested scope/,
  );
});

test('start leads to a stage, every stage is reachable and end can be reached', () => {
  expect(withFactory((d) => edit(d, FACTORY, '  start:\n    to: plan', '  start:\n    to: end')), /\/blueprint\/start\/to must name a stage, not end/);
  expect(withFactory((d) => edit(d, FACTORY, '  start:\n    to: plan', '  start:\n    to: planning')), /\/blueprint\/start\/to names planning, which is not a stage in this scope/);
  expect(withFactory((d) => edit(d, FACTORY, '      to: end', '      to: handoff')), /\/blueprint: end is not reachable from start/);
  expect(withFactory((d) => edit(d, FACTORY, '        - stage: audit-tests\n          when: Every gate passed', '        - stage: e2e\n          when: Every gate passed')), /\/stages\/audit-tests is not reachable from start/);
});

test('every conditional edge has one distinct outcome and every gate a trigger', () => {
  expect(withFactory((d) => edit(d, FACTORY, '          when: Any gate failed.\n          x-local: { outcome: fail }', '          when: Any gate failed.')), /\/stages\/verify\/to\/0: a conditional edge needs x-local\.outcome/);
  expect(withFactory((d) => edit(d, FACTORY, '          when: Every gate passed.\n          x-local: { outcome: pass }', '          when: Every gate passed.\n          x-local: { outcome: fail }')), /\/stages\/verify\/to\/1: outcome fail appears twice/);
  expect(withFactory((d) => edit(d, FACTORY, '          x-local: { opensWhen: [codeowners], paths: changed }\n', '')), /\/gates\/founder_merge: a gate needs x-local\.opensWhen/);
});

test('a passing task takes the founder pipeline, in order', () => {
  expect(withFactory((d) => edit(d, FACTORY, '        - stage: publish\n          when: The verdict is APPROVE', '        - stage: merge\n          when: The verdict is APPROVE')), /a passing task must go plan > plan-review > implement > verify > audit-tests > e2e > review > publish > merge > handoff > end, but goes .*review > merge/);
  expect(withFactory((d) => edit(d, FACTORY, '      x-local:\n        deterministic: true\n        gates:', '      x-local:\n        gates:')), /\/stages\/verify: x-local\.deterministic must be true/);
  expect(withFactory((d) => edit(d, FACTORY, '      x-local:\n        model: final', '      x-local:\n        deterministic: true\n        model: final')), /\/stages\/review: x-local\.deterministic must be false/);
  expect(withFactory((d) => edit(d, FACTORY, '      worker: e2e-explorer', '      worker: implementer')), /\/stages\/e2e: its worker must have workerRole verify/);
});

test('a deterministic stage is one leaf stage of the foreman, so no agent decides it', () => {
  expect(withFactory((d) => edit(d, FACTORY, '      worker: foreman\n      description: The runtime lands', '      worker: implementer\n      description: The runtime lands')), /\/stages\/merge: a deterministic stage is one leaf stage of the foreman/);
  expect(
    withFactory((d) => {
      edit(d, FACTORY, '      prompt:\n        file: stages/verify.md\n', '      start: { to: lgtm }\n      stages:\n        lgtm:\n          worker: reviewer\n          prompt:\n            file: stages/verify.md\n          to: end\n');
      edit(d, FACTORY, '      worker: foreman\n      description: The runtime runs the local gates', '      worker: implementer\n      description: The runtime runs the local gates');
    }),
    /\/stages\/verify: a deterministic stage is one leaf stage of the foreman/,
  );
});

test('the founder gates and the verify selection read the real files', () => {
  expect(withFactory((d) => edit(d, FACTORY, 'sensitivePaths: .github/CODEOWNERS', 'sensitivePaths: docs/empty-owners')), /\/ x-local: \/sensitivePaths must be equal to constant/);
  expect(withFactory((d) => edit(d, FACTORY, 'gates: docs/testing/gates', 'gates: docs/g')), /\/ x-local: \/gates must be equal to constant/);
  expect(withFactory((d) => edit(d, FACTORY, 'ciJobs: [tools-gate, docs-gate, workspace-gate, harness-gate]', 'ciJobs: [tools-gate, docs-gate, workspace-gate]')), /\/stages\/verify x-local: \/gates\/ciJobs must NOT have fewer than 4 items/);
  expect(withFactory((d) => edit(d, FACTORY, 'backlog: docs/product/tasks', 'backlog: ../../../tasks')), /\/ x-local: \/backlog must match pattern/);
  expect(withFactory((d) => edit(d, FACTORY, 'skills: .claude/skills', 'skills: C:/skills')), /\/ x-local: \/skills must match pattern/);
  expect(withFactory((d) => edit(d, 'factory/runners/local-windows.yaml', 'worktreeRoot: ../brand-platform-worktrees', 'worktreeRoot: C:/')), /local-windows\.yaml \/ x-local: \/worktreeRoot must match pattern/);
});

test('every failure returns to the coding agent, and the founder gates stay', () => {
  expect(withFactory((d) => edit(d, FACTORY, '        - stage: implement\n          when: A criterion could break', '        - stage: audit-tests\n          when: A test is missing')), /\/stages\/audit-tests: a failure must return to implement/, /\/stages\/audit-tests: a fail edge must go to implement, not audit-tests/);
  expect(withFactory((d) => edit(d, FACTORY, "        - stage: implement\n          when: The founder answered 'revise'.", "        - stage: review\n          when: The founder answered 'revise'.")), /\/stages\/merge: a revise edge must go to implement, not review/);
  expect(withFactory((d) => edit(d, FACTORY, "        - stage: implement\n          when: The founder answered 'revise'.", "        - stage: merge\n          when: The founder answered 'revise'.")), /\/stages\/merge: a revise edge must go to implement, not merge/);
  expect(withFactory((d) => edit(d, FACTORY, '        - stage: publish\n          when: The verdict is APPROVE', "        - stage: review\n          when: Try again.\n          x-local: { outcome: revise }\n        - stage: publish\n          when: The verdict is APPROVE")), /\/stages\/review: only a stage with a founder gate may have a revise edge/);
  expect(
    withFactory((d) => {
      edit(d, FACTORY, '        - stage: publish\n          when: The verdict is APPROVE', "        - stage: implement\n          when: Rework.\n          x-local: { outcome: revise }\n        - stage: publish\n          when: The verdict is APPROVE");
      edit(d, FACTORY, '      x-local:\n        model: final', '      gates:\n        second_look:\n          prompt: Look again.\n          outputs: A note.\n          x-local: { opensWhen: [openQuestions], paths: changed }\n      x-local:\n        model: final');
    }),
    /\/stages\/review: only a stage with a founder gate may have a revise edge/,
  );
  expect(withFactory((d) => edit(d, FACTORY, '        gates: { when: pr, status: exists, ciJobs: [tools-gate, docs-gate, workspace-gate, harness-gate] }\n', '')), /\/stages\/verify: x-local\.gates must select the gates it runs/);
  expect(withFactory((d) => edit(d, FACTORY, '        model: final\n', '        model: quick\n')), /\/stages\/review: x-local\.model must be final/);
  expect(withFactory((d) => edit(d, FACTORY, '        onlyWhenDeep: true\n', '')), /\/stages\/review: x-local\.onlyWhenDeep must be true/);
  expect(withFactory((d) => edit(d, FACTORY, '      x-local:\n        model: quick\n', '')), /\/stages\/audit-tests: x-local\.model must be quick/);
  expect(withFactory((d) => edit(d, FACTORY, '    quick: claude-sonnet-5-6\n', '')), /x-local.*must have required property 'quick'/);
  expect(withFactory((d) => edit(d, 'factory/workers/reviewer/worker.md', 'workerRole: review\n', 'workerRole: review\nharness:\n  type: codex\n')), /\/stages\/review: its worker reviewer runs on codex, but a tiered stage runs on Claude Code/);
  expect(withFactory((d) => edit(d, FACTORY, '        - stage: e2e\n          when: The tests prove', '        - stage: review\n          when: The tests prove')), /a passing task must go .* > audit-tests > e2e > review > publish > merge > handoff > end, but goes .* > audit-tests > review/);
  expect(withFactory((d) => edit(d, FACTORY, '        requiresApp: true', '        requiresApp: false')), /\/stages\/e2e: x-local\.requiresApp must be true/);
  expect(withFactory((d) => edit(d, FACTORY, 'opensWhen: [codeowners], paths: changed', 'opensWhen: [openQuestions], paths: changed')), /\/stages\/merge: needs gate founder_merge opening on codeowners for changed paths/);
  const opens = 'opensWhen: [codeowners, openQuestions, founderEdits, planReview], paths: planned';
  for (const reason of ['codeowners', 'openQuestions', 'founderEdits', 'planReview']) {
    const left = opens.replace(new RegExp(`${reason}(, )?`), '').replace(', ]', ']');
    expect(withFactory((d) => edit(d, FACTORY, opens, left)), /\/stages\/plan-review: needs gate founder_plan opening on codeowners and openQuestions and founderEdits and planReview for planned paths/);
  }
  // FD-024: what fails before there is code goes back to the planner, and another provider's model reviews the plan
  expect(withFactory((d) => edit(d, FACTORY, '        - stage: plan\n          when: The review shows a gap', '        - stage: implement\n          when: The review shows a gap')), /\/stages\/plan-review: a fail edge must go to plan, not implement/);
  expect(withFactory((d) => edit(d, FACTORY, "        - stage: plan\n          when: The founder answered 'revise'.", "        - stage: implement\n          when: The founder answered 'revise'.")), /\/stages\/plan-review: a revise edge must go to plan, not implement/);
  expect(withFactory((d) => edit(d, FACTORY, "        - stage: plan\n          when: The plan's front matter", "        - stage: implement\n          when: The plan's front matter")), /\/stages\/plan: a revise edge must go to plan, not implement/);
  expect(withFactory((d) => edit(d, FACTORY, '        - stage: plan\n          when: The review shows a gap, and the planner has had no round to close one since the founder last spoke. It takes no return from loopLimit.\n          x-local: { outcome: fail }\n', '')), /\/stages\/plan-review: a failure must return to plan/);
  expect(withFactory((d) => edit(d, 'factory/workers/plan-reviewer/worker.md', 'harness:\n  type: codex\n  model: gpt-6.3-astra\n  reasoningLevel: high\n', '')), /\/stages\/plan-review: its worker must run on another provider than the planner's/);
});

test('verify selects real gates that run before a pull request exists', () => {
  expect(withFactory((d) => { rmSync(join(d, 'docs/testing/gates'), { recursive: true }); mkdirSync(join(d, 'docs/testing/gates')); }), /\/stages\/verify: x-local\.gates selects no gate/);
  expect(withFactory((d) => put(d, 'docs/testing/gates/G-900.yaml', 'id: G-901\n')), /\/x-local\/gates: docs\/testing\/gates\/G-900\.yaml: id is "G-901"/);
  expect(withFactory((d) => edit(d, 'docs/testing/gates/G-006.yaml', 'command: node tools/check-tsconfig.mjs', 'command: node tools/check-tsconfig.mjs --pr-body FILE')), /\/stages\/verify: gate G-006 \(node tools\/check-tsconfig\.mjs --pr-body FILE\) cannot run before a pull request exists/);
});

test('every harness runs the agent guard through a supported, strict, attached hook source', () => {
  expect(withFactory((d) => edit(d, FACTORY, 'format: codex', 'format: cursor')), /factory\.yaml: \/hooks\/1: format cursor is not supported/);
  expect(withFactory((d) => edit(d, FACTORY, 'path: .codex', 'path: .codex-old')), /\/hooks\/1: format codex reads \.codex\/hooks\.json, so path must be \.codex/);
  expect(withFactory((d) => rmSync(join(d, '.agents/hooks.json'))), /\/hooks\/2: \.agents\/hooks\.json does not exist/);
  expect(withFactory((d) => edit(d, FACTORY, `    path: .claude\n    ${REPO}\n    strict: true`, `    path: .claude\n    ${REPO}\n    strict: false`)), /\/hooks\/0: strict must be true/);
  expect(withFactory((d) => edit(d, FACTORY, `    path: .claude\n    ${REPO}\n`, '    path: .claude\n')), /\/hooks\/0: repository must name an attached repository/);
  expect(withFactory((d) => edit(d, FACTORY, `    path: .claude\n    ${REPO}\n`, '    path: .claude\n    repository: { owner: someone, name: elsewhere }\n')), /\/hooks\/0: repository must name an attached repository/);
  expect(withFactory((d) => edit(d, FACTORY, '  - format: antigravity', '  - format: claude-code')), /\/hooks has no antigravity source/);
  expect(withFactory((d) => edit(d, FACTORY, '  runner: local-windows', `  runner: local-windows\n  hooks:\n    - { format: cursor, path: .cursor, ${REPO}, strict: true }`)), /\/workerDefaults\/hooks\/0: format cursor is not supported/);
  expect(withFactory((d) => edit(d, 'factory/workers/planner/worker.md', 'workerRole: spec', `workerRole: spec\nhooks:\n  - { format: codex, path: .codex, strict: false, ${REPO} }`)), /planner\/worker\.md\/hooks\/0: strict must be true/);
});

test('repositories name their forge, and required repositories are attached', () => {
  expect(withFactory((d) => edit(d, FACTORY, 'codeForges:\n  - github', 'codeForges:\n  - github\n  - gitlab')), /\/repositories\/0: codeForge is required when codeForges has more than one entry/);
  expect(withFactory((d) => edit(d, FACTORY, '    name: brand-platform\nworkerDefaults', '    name: brand-platform\n    codeForge: gitlab\nworkerDefaults')), /\/repositories\/0: codeForge gitlab is not in codeForges/);
  expect(withFactory((d) => edit(d, FACTORY, '  runner: local-windows', '  runner: local-windows\n  requiredRepos: [{ owner: someone, name: elsewhere }]')), /\/workerDefaults: requiredRepos names someone\/elsewhere/);
  expect(withFactory((d) => edit(d, 'factory/workers/planner/worker.md', 'workerRole: spec', 'workerRole: spec\nrequiredRepos: [{ owner: someone, name: elsewhere }]')), /planner\/worker\.md: requiredRepos names someone\/elsewhere/);
});

test('one foreman; workers are used, unspawnable under a blueprint, and on declared runners and harnesses', () => {
  expect(withFactory((d) => edit(d, 'factory/workers/planner/worker.md', 'workerRole: spec', 'workerRole: foreman')), /exactly one worker must have workerRole: foreman, found 2/);
  expect(withFactory((d) => put(d, 'factory/workers/spare/worker.md', worker('workerRole: custom'))), /workers\/spare\/worker\.md: no blueprint stage uses this worker/);
  expect(withFactory((d) => edit(d, 'factory/workers/planner/worker.md', 'workerRole: spec', 'workerRole: spec\nextends: warp/acme/planner@1')), /planner\/worker\.md: extends is not supported by this runtime/);
  expect(withFactory((d) => edit(d, FACTORY, 'workerDefaults:', 'extends: acme/defaults\nworkerDefaults:')), /factory\.yaml: \/extends: shared Factory components are not supported by this runtime/);
  expect(withFactory((d) => edit(d, 'factory/workers/planner/worker.md', 'workerRole: spec', 'workerRole: spec\nspawnableBy: []')), /planner\/worker\.md: spawnableBy must not be declared when a blueprint exists/);
  expect(withFactory((d) => edit(d, FACTORY, 'runner: local-windows', 'runner: local-mac')), /\/workerDefaults\/runner: no factory\/runners\/local-mac\.yaml/);
  expect(withFactory((d) => edit(d, 'factory/workers/planner/worker.md', 'workerRole: spec', 'workerRole: spec\nrunner: local-mac')), /planner\/worker\.md: runner local-mac has no factory\/runners\/local-mac\.yaml/);
  expect(withFactory((d) => edit(d, FACTORY, '    type: claude-code\n    model: claude-opus-5-6', '    type: pi\n    model: claude-opus-5-6')), /\/workerDefaults\/harness\/type pi has no entry in \/x-local\/harnesses/);
  expect(withFactory((d) => edit(d, 'factory/workers/planner/worker.md', 'workerRole: spec', "workerRole: spec\nharness: { type: cursor-agent, model: '' }")), /planner\/worker\.md: harness cursor-agent has no entry/);
});

test('scorers have unique names and labels, real targets, and passing and failing labels', () => {
  expect(withFactory((d) => edit(d, 'factory/scorers/review-quality/scorer.md', 'name: Review quality', 'name: Plan quality')), /scorer name Plan quality is used twice/);
  expect(withFactory((d) => edit(d, 'factory/scorers/plan-quality/scorer.md', '  - value: gaps', '  - value: testable')), /plan-quality\/scorer\.md: label values must be unique/);
  expect(withFactory((d) => edit(d, 'factory/scorers/plan-quality/scorer.md', 'stages: [plan]', 'stages: [planning]')), /plan-quality\/scorer\.md: stage planning is not in the blueprint/);
  expect(withFactory((d) => edit(d, 'factory/scorers/plan-quality/scorer.md', 'stages: [plan]', 'workers: [architect]')), /plan-quality\/scorer\.md: worker architect has no factory\/workers\/architect\/worker\.md/);
  expect(withFactory((d) => edit(d, 'factory/scorers/plan-quality/scorer.md', 'passingScore: 1', 'passingScore: 0')), /needs at least one passing and one failing label for passingScore 0/);
});

test('automations target a real stage or worker, with at most one unnamed schedule', () => {
  const cron = (name) => `  - provider: schedule\n    event: cron_fired\n    schedule: { ${name}cron: "0 1 * * *" }\n`;
  const automation = (front) => (d) => put(d, 'factory/automations/nightly/automation.md', `---\n${front}---\nRun the sweep.\n`);
  expect(withFactory(automation(`stage: nightly-sweep\ntriggers:\n${cron('')}`)), /automations\/nightly\/automation\.md: stage nightly-sweep is not in the blueprint/);
  expect(withFactory(automation(`worker: sweeper\ntriggers:\n${cron('')}`)), /automations\/nightly\/automation\.md: worker sweeper has no factory\/workers\/sweeper\/worker\.md/);
  expect(withFactory(automation(`stage: verify\ntriggers:\n${cron('')}${cron('')}`)), /automations\/nightly\/automation\.md: at most one schedule may omit name/);
  assert.deepEqual(withFactory(automation(`stage: verify\ntriggers:\n${cron('name: a, ')}${cron('')}`)), [], 'one named and one unnamed schedule is allowed');
});

test('the local runtime settings exist and point at real files', () => {
  expect(withFactory((d) => edit(d, FACTORY, 'x-local:\n  skills:', 'unused:\n  skills:')), /factory\.yaml: \/x-local is required by the local runtime/);
  expect(withFactory((d) => rmSync(join(d, '.github/CODEOWNERS'))), /\/x-local\/sensitivePaths: \.github\/CODEOWNERS does not exist/);
  expect(withFactory((d) => put(d, '.gitignore', 'node_modules/\n')), /\/x-local\/runRecords: \.factory\/runs must be listed in \.gitignore/);
});
