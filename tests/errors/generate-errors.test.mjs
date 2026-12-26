// G-018 (T0-021): `pnpm generate:errors` refuses a duplicate, removed or changed-meaning error code, compared with the
// catalogue at the merge base of origin/main and HEAD, and generates the constants of packages/errors.
// Each test runs the real command in a git repository of its own; the catalogues are in tests/fixtures/errors/.
// Run: node --test tests/errors/generate-errors.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CATALOGUE = 'docs/api/error-catalogue.yaml';
const OUTPUT = 'packages/errors/src/generated/catalogue.ts';
const STALE = '// the output of an earlier run\n';

const fixture = (name, side) => readFileSync(path.join(ROOT, 'tests/fixtures/errors', name, `${side}.yaml`), 'utf8');
const withEntry = (entry) => `${fixture('compatible', 'base')}  - { ${entry}, retryable: false, clientAction: "x", stage: "0" }\n`;

function repository(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'errors-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const write = (rel, text) => {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), text);
  };
  const commit = (rel, text) => {
    write(rel, text);
    git('add', '-A');
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.test', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'change');
  };
  git('init', '-q', '-b', 'main');
  write(OUTPUT, STALE);
  return {
    git,
    write,
    commit,
    generate() {
      const run = spawnSync(process.execPath, [path.join(ROOT, 'tools/generate-errors.mjs'), '--root', root], { encoding: 'utf8' });
      return { status: run.status, text: `${run.stdout}${run.stderr}`, stdout: run.stdout, output: readFileSync(path.join(root, OUTPUT), 'utf8') };
    },
  };
}

function generate(t, base, head) {
  const repo = repository(t);
  repo.commit(CATALOGUE, base);
  repo.git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  repo.commit(CATALOGUE, head);
  return repo.generate();
}
const generateFixture = (t, name) => generate(t, fixture(name, 'base'), fixture(name, 'head'));

function refuses(result, ...messages) {
  assert.equal(result.status, 1, result.text);
  for (const message of messages) assert.match(result.text, message);
  assert.equal(result.output, STALE, 'nothing is written');
}

test('G-018: a duplicate code fails and writes nothing', (t) => {
  refuses(generateFixture(t, 'duplicate-code'), /STOCK_INSUFFICIENT: listed more than once/);
});

test('G-018: a duplicate code fails when both entries are identical', (t) => {
  const base = fixture('duplicate-code', 'base');
  const line = base.split('\n').find((l) => l.includes('STOCK_INSUFFICIENT'));
  refuses(generate(t, base, `${base}${line}\n`), /STOCK_INSUFFICIENT: listed more than once/);
});

test('G-018: a changed status fails', (t) => {
  refuses(generateFixture(t, 'status-change'), /STOCK_INSUFFICIENT: status changed from 409 to 422/);
});

test('G-018: a changed kind fails', (t) => {
  refuses(generateFixture(t, 'kind-change'), /APPROVAL_REQUIRED: kind changed from pending to error/, /APPROVAL_REQUIRED: status changed from 202 to 409/);
});

test('G-018: a removed or renamed code fails', (t) => {
  refuses(generateFixture(t, 'removed-code'), /ORDER_NOT_FOUND: removed/);
});

test('G-018: a removed pending code fails', (t) => {
  const base = fixture('compatible', 'base');
  const head = base.split('\n').filter((line) => !line.includes('APPROVAL_REQUIRED')).join('\n');
  refuses(generate(t, base, head), /APPROVAL_REQUIRED: removed/);
});

test('G-018: a change that is not committed yet is checked too', (t) => {
  const repo = repository(t);
  repo.commit(CATALOGUE, fixture('status-change', 'base'));
  repo.git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  repo.write(CATALOGUE, fixture('status-change', 'head'));
  refuses(repo.generate(), /STOCK_INSUFFICIENT: status changed from 409 to 422/);
});

test('G-018: 400 and 599 are problem statuses', (t) => {
  const head = `${withEntry('code: FIRST_STATUS, status: 400')}  - { code: LAST_STATUS, status: 599, retryable: true }\n`;

  const { status, text, output } = generate(t, fixture('compatible', 'base'), head);

  assert.equal(status, 0, text);
  assert.match(output, /^ {2}FIRST_STATUS: \{ status: 400, retryable: false \},$/m);
  assert.match(output, /^ {2}LAST_STATUS: \{ status: 599, retryable: true \},$/m);
});

test('G-018: the gate and the CI job run the command, then fail when the committed constants differ', () => {
  const read = (rel) => parse(readFileSync(path.join(ROOT, rel), 'utf8'));
  const commands = ['pnpm generate:errors', 'git diff --exit-code -- packages/errors/src/generated'];

  const gate = read('docs/testing/gates/G-018.yaml');
  const steps = read('.github/workflows/ci.yml').jobs['workspace-gate'].steps.filter((step) => step.run?.includes(commands[0]));

  assert.equal(gate.command, commands.join(' && '));
  assert.deepEqual(steps.map((step) => step.run.trim().split('\n')), [commands]);
});

test('G-018: the CI job checks out the full history the merge base needs', () => {
  const { steps } = parse(readFileSync(path.join(ROOT, '.github/workflows/ci.yml'), 'utf8')).jobs['workspace-gate'];

  const checkouts = steps.filter((step) => step.uses?.startsWith('actions/checkout@'));

  assert.deepEqual(checkouts.map((step) => step.with?.['fetch-depth']), [0]);
});

for (const [name, base] of [['is not valid YAML', 'codes: [\n'], ['has no codes', 'version: 1\n'], ['has an empty entry', 'codes:\n  -\n']]) {
  test(`G-018: a base catalogue that ${name} fails`, (t) => {
    refuses(generate(t, base, fixture('compatible', 'head')), /^generate:errors: docs\/api\/error-catalogue\.yaml at the merge base [0-9a-f]{40} /m);
  });
}

test('G-018: compatible changes pass and are generated', (t) => {
  const result = generateFixture(t, 'compatible');

  assert.equal(result.status, 0, result.text);
  assert.equal(result.stdout.trimEnd().split('\n').at(-1), `generate:errors: 3 problems and 1 pending states written to ${OUTPUT}`);
  assert.match(result.output, /^ {2}CART_EMPTY: \{ status: 409, retryable: false \},$/m);
  assert.match(result.output, /^ {2}STOCK_INSUFFICIENT: \{ status: 409, retryable: false \},$/m);
});

test('G-018: a code that main gained after the branch started is not a removed code', (t) => {
  const repo = repository(t);
  repo.commit(CATALOGUE, fixture('compatible', 'base'));
  repo.git('checkout', '-q', '-b', 'feature');
  repo.commit('note.txt', 'work on the branch\n');
  repo.git('checkout', '-q', 'main');
  repo.commit(CATALOGUE, withEntry('code: CART_EMPTY, status: 409'));
  repo.git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  repo.git('checkout', '-q', 'feature');

  const result = repo.generate();

  assert.equal(result.status, 0, result.text);
});

test('G-018: a pending code is never generated as a problem', (t) => {
  const { output } = generateFixture(t, 'compatible');

  const [problems, pendingStates] = output.split('export const pendingStates');
  assert.doesNotMatch(problems, /APPROVAL_REQUIRED/);
  assert.match(pendingStates, /^ {2}APPROVAL_REQUIRED: \{ retryable: false \},$/m);
  assert.doesNotMatch(pendingStates, /STOCK_INSUFFICIENT|ORDER_NOT_FOUND|CART_EMPTY/);
});

test('G-018: a status that does not fit the kind fails: 202 without kind: pending', (t) => {
  refuses(generateFixture(t, 'pending-as-problem'), /PAYMENT_UNKNOWN_STATE: status 202 does not fit kind error/);
});

for (const [entry, message] of [
  ['kind: pending, status: 409', /NEW_STATE: status 409 does not fit kind pending/],
  ['status: 399', /NEW_STATE: status 399 does not fit kind error/],
  ['status: 600', /NEW_STATE: status 600 does not fit kind error/],
  ['status: 409.5', /NEW_STATE: status 409\.5 does not fit kind error/],
  ['status: "409"', /NEW_STATE: status "409" does not fit kind error/],
]) {
  test(`G-018: a status that does not fit the kind fails: ${entry}`, (t) => {
    refuses(generate(t, fixture('compatible', 'base'), withEntry(`code: NEW_STATE, ${entry}`)), message);
  });
}

for (const [kind, message] of [
  ['warning', /NEW_STATE: unknown kind "warning"/],
  ['[error]', /NEW_STATE: unknown kind \["error"\]/],
  ['null', /NEW_STATE: unknown kind null/],
]) {
  test(`G-018: an unknown kind fails: ${kind}`, (t) => {
    refuses(generate(t, fixture('compatible', 'base'), withEntry(`code: NEW_STATE, kind: ${kind}, status: 409`)), message);
  });
}

for (const [entry, message] of [
  ['status: 409', /NEW_STATE: retryable is undefined, not true or false/],
  ['status: 409, retryable: 2', /NEW_STATE: retryable is 2, not true or false/],
  ['status: 409, retryable: "true"', /NEW_STATE: retryable is "true", not true or false/],
  ['status: 409, retryable: null', /NEW_STATE: retryable is null, not true or false/],
  ['kind: pending, status: 202, retryable: 2', /NEW_STATE: retryable is 2, not true or false/],
]) {
  test(`G-018: a retryable that is not true or false fails: ${entry}`, (t) => {
    const base = fixture('compatible', 'base');
    refuses(generate(t, base, `${base}  - { code: NEW_STATE, ${entry} }\n`), message);
  });
}

for (const [name, field, message] of [
  ['is missing', '', /code undefined is not SCREAMING_SNAKE_CASE/],
  ['is a list holding a shipped code', 'code: [STOCK_INSUFFICIENT], ', /code \["STOCK_INSUFFICIENT"\] is not SCREAMING_SNAKE_CASE/],
  ['is not an identifier', 'code: STOCK-LOW, ', /code "STOCK-LOW" is not SCREAMING_SNAKE_CASE/],
  ['is lowercase', 'code: stock_low, ', /code "stock_low" is not SCREAMING_SNAKE_CASE/],
  ['is a single word', 'code: CONFLICT, ', /code "CONFLICT" is not SCREAMING_SNAKE_CASE of two or more words/],
]) {
  test(`G-018: a code that ${name} fails`, (t) => {
    refuses(generate(t, fixture('compatible', 'base'), withEntry(`${field}kind: pending, status: 202`)), message);
  });
}

test('G-018: no merge base or no base catalogue fails with a message', async (t) => {
  const catalogue = fixture('compatible', 'base');
  await t.test('origin/main is missing', (t2) => {
    const repo = repository(t2);
    repo.commit(CATALOGUE, catalogue);
    refuses(repo.generate(), /generate:errors: cannot find the merge base of origin\/main and HEAD/);
  });
  await t.test('origin/main shares no history with HEAD', (t2) => {
    const repo = repository(t2);
    repo.commit(CATALOGUE, catalogue);
    repo.git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    repo.git('checkout', '-q', '--orphan', 'unrelated');
    repo.commit('note.txt', 'another history\n');
    refuses(repo.generate(), /generate:errors: cannot find the merge base of origin\/main and HEAD/);
  });
  await t.test('the merge base has no catalogue', (t2) => {
    const repo = repository(t2);
    repo.commit('note.txt', 'before the catalogue\n');
    repo.git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    repo.commit(CATALOGUE, catalogue);
    refuses(repo.generate(), /generate:errors: cannot read docs\/api\/error-catalogue\.yaml at the merge base/);
  });
});
