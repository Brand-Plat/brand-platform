// Spike S-005: the prototype migration linter (tools/lint-migrations.mjs) and the Squawk behaviour it relies on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const TOOL = 'tools/lint-migrations.mjs';
const SQUAWK = ['node_modules/squawk-cli/js/bin/squawk', '--config', 'spikes/s-005/squawk.toml', '--reporter', 'json'];
const NAME = '20270101000000_spike.sql';
const SETS = "SET lock_timeout = '5s';\nSET statement_timeout = '60s';";
const INDEX = 'CREATE INDEX CONCURRENTLY IF NOT EXISTS item_name_idx ON item (name);';
const SAFE = 'CREATE TABLE item (id bigint PRIMARY KEY);';
const MISSING_OPTION = '`transaction:false` is missing from the up marker';
const NOT_ALONE = 'it must be the only statement of its section';

const node = (args) => spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8' });

function withFile(sql, use) {
  const folder = mkdtempSync(join(tmpdir(), 's-005-'));
  try {
    const file = join(folder, NAME);
    writeFileSync(file, sql);
    return use(file);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function lint(sql) {
  return withFile(sql, (file) => {
    const run = node([TOOL, file]);
    assert.equal(run.stderr, '');
    const findings = run.stdout
      .split('\n')
      .filter((line) => line.startsWith(file))
      .map((line) => line.slice(file.length + 1));
    return { status: run.status, findings };
  });
}

const rules = ({ findings }) => findings.map((finding) => finding.split(': ', 2).join(': '));

const refuses = (sql, finding) => assert.deepEqual(lint(sql), { status: 1, findings: [finding] });
const passes = (sql) => assert.deepEqual(lint(sql), { status: 0, findings: [] });

const DROP_IN_DOWN = `-- migrate:up\n${SETS}\n${SAFE}\n-- migrate:down\nDROP TABLE item;\n`;

test('S-005 AC-6: Squawk reports nothing from the down section', () => {
  refuses(DROP_IN_DOWN, '6: marker: the down section must be empty');
});

test('S-005 AC-6: Squawk on the raw file does report the down section', () => {
  const found = withFile(DROP_IN_DOWN, (file) => JSON.parse(node([...SQUAWK, file]).stdout));

  assert.ok(found.some((finding) => finding.rule_name === 'ban-drop-table' && finding.line === 5));
});

test('S-005 AC-6: a finding in an up section has its line in the file', () => {
  const result = lint(`-- migrate:up\n${SETS}\nDROP TABLE item;\n-- migrate:down\n`);

  assert.equal(result.status, 1);
  assert.deepEqual(rules(result), ['4: ban-drop-table']);
});

test('S-005 AC-6: a second up section is linted too', () => {
  const second = `-- migrate:up\n${SETS}\nDROP TABLE item;\n-- migrate:down\n`;

  const result = lint(`-- migrate:up\n${SETS}\n${SAFE}\n-- migrate:down\n${second}`);

  assert.equal(result.status, 1);
  assert.deepEqual(rules(result), ['9: ban-drop-table']);
});

test('S-005 AC-6: the first of two up sections is linted too', () => {
  const second = `-- migrate:up\n${SETS}\n${SAFE}\n-- migrate:down\n`;

  const result = lint(`-- migrate:up\n${SETS}\nDROP TABLE item;\n-- migrate:down\n${second}`);

  assert.equal(result.status, 1);
  assert.deepEqual(rules(result), ['4: ban-drop-table']);
});

test('S-005 AC-6: every file of a run is linted, wherever the bad one stands', () => {
  const clean = `-- migrate:up\n${SETS}\n${SAFE}\n-- migrate:down\n`;
  const bad = `-- migrate:up\n${SETS}\nDROP TABLE item;\n-- migrate:down\n`;

  withFile(clean, (first) =>
    withFile(bad, (broken) =>
      withFile(clean, (last) => {
        const run = node([TOOL, first, broken, last]);

        const findings = run.stdout.split('\n').filter((line) => line.includes('.sql:'));
        assert.equal(run.status, 1);
        assert.equal(findings.length, 1);
        assert.ok(findings[0].startsWith(`${broken}:4: ban-drop-table: `));
      }),
    ),
  );
});

test('S-005 AC-7: Squawk itself lets a concurrent index that is alone in its file pass the concurrent rule', () => {
  const found = withFile(`${INDEX}\n`, (file) => JSON.parse(node([...SQUAWK, file]).stdout));

  assert.deepEqual(found.map((finding) => finding.rule_name).sort(), ['require-lock-timeout', 'require-statement-timeout']);
});

test('S-005 AC-7a: a concurrent index alone without the option fails and names the option', () => {
  const result = lint(`-- migrate:up\n${INDEX}\n-- migrate:down\n`);

  assert.equal(result.status, 1);
  assert.ok(result.findings.some((finding) => finding.startsWith('2: ') && finding.includes(MISSING_OPTION)));
});

test('S-005 AC-7a: it fails the same way when both timeout rules are ignored inline', () => {
  const ignore = '-- squawk-ignore require-lock-timeout, require-statement-timeout';

  const result = lint(`-- migrate:up\n${ignore}\n${INDEX}\n-- migrate:down\n`);

  assert.equal(result.status, 1);
  assert.deepEqual(rules(result), ['3: ban-concurrent-index-creation-in-transaction']);
  assert.ok(result.findings[0].includes(MISSING_OPTION));
});

test('S-005 AC-7a: a concurrent index alone under transaction:true fails and names the option', () => {
  const result = lint(`-- migrate:up transaction:true\n${INDEX}\n-- migrate:down\n`);

  assert.equal(result.status, 1);
  assert.ok(result.findings.some((finding) => finding.startsWith('2: ') && finding.includes(MISSING_OPTION)));
});

test('S-005 AC-7b: both SETs and a concurrent index without the option fail and name the option', () => {
  const result = lint(`-- migrate:up\n${SETS}\n${INDEX}\n-- migrate:down\n`);

  assert.equal(result.status, 1);
  assert.deepEqual(rules(result), ['4: ban-concurrent-index-creation-in-transaction']);
  assert.ok(result.findings[0].includes(MISSING_OPTION));
});

test('S-005 AC-7c: both SETs and a concurrent index under transaction:false fail', () => {
  const result = lint(`-- migrate:up transaction:false\n${SETS}\n${INDEX}\n-- migrate:down\n`);

  assert.equal(result.status, 1);
  assert.deepEqual(rules(result), ['4: ban-concurrent-index-creation-in-transaction']);
  assert.ok(result.findings[0].includes(NOT_ALONE));
});

test('S-005 AC-7d: a concurrent index alone under transaction:false passes', () => {
  passes(`-- migrate:up transaction:false\n${INDEX}\n-- migrate:down\n`);
});

test('S-005 AC-7e: a default section with no timeouts fails both timeout rules', () => {
  const result = lint('-- migrate:up\nALTER TABLE item ADD COLUMN name text;\n-- migrate:down\n');

  assert.equal(result.status, 1);
  assert.deepEqual(rules(result).sort(), ['2: require-lock-timeout', '2: require-statement-timeout']);
});

test('S-005 AC-7e: a transaction:true section with no timeouts fails both timeout rules', () => {
  const result = lint('-- migrate:up transaction:true\nALTER TABLE item ADD COLUMN name text;\n-- migrate:down\n');

  assert.equal(result.status, 1);
  assert.deepEqual(rules(result).sort(), ['2: require-lock-timeout', '2: require-statement-timeout']);
});

test('S-005 AC-7: each section of a file is linted by its own option', () => {
  const alone = `-- migrate:up transaction:false\n${INDEX}\n-- migrate:down\n`;
  const noTimeouts = '-- migrate:up\nALTER TABLE item ADD COLUMN name text;\n-- migrate:down\n';

  assert.deepEqual(rules(lint(alone + noTimeouts)).sort(), ['5: require-lock-timeout', '5: require-statement-timeout']);
  assert.deepEqual(rules(lint(noTimeouts + alone)).sort(), ['2: require-lock-timeout', '2: require-statement-timeout']);
});

test('S-005 AC-8: a file with no up marker is refused', () => {
  refuses(`${SAFE}\n`, '1: marker: there is no up marker');
});

test('S-005 AC-8: an up marker with no down marker is refused', () => {
  refuses(`-- a note\n-- migrate:up\n${SAFE}\n`, '2: marker: this up marker has no down marker');
});

test('S-005 AC-8: an up marker followed by another up marker is refused', () => {
  refuses(
    `-- migrate:up\n${SAFE}\n-- migrate:up\n${SETS}\n-- migrate:down\n`,
    '1: marker: this up marker has no down marker',
  );
});

test('S-005 AC-8: a statement before the first up marker is refused', () => {
  refuses(
    `-- a note\n${SAFE}\n-- migrate:up\n${SAFE}\n-- migrate:down\n`,
    '2: marker: a statement stands before the first up marker',
  );
});

test('S-005 AC-8: a down marker before the up marker is refused', () => {
  refuses(
    `-- migrate:down\n-- migrate:up\n${SAFE}\n-- migrate:down\n`,
    '1: marker: this down marker stands before the first up marker',
  );
});

test('S-005 AC-8: a down marker with no up marker of its own is refused', () => {
  refuses(
    `-- migrate:up\n${SAFE}\n-- migrate:down\n-- migrate:down\n`,
    '4: marker: this down marker has no up marker of its own',
  );
});

test('S-005 AC-8: a non-empty down section is refused', () => {
  refuses(`-- migrate:up\n${SAFE}\n-- migrate:down\n\nSELECT 1;\n`, '5: marker: the down section must be empty');
});

const OPTION = 'marker: the only text allowed after a marker is `transaction:true` or `transaction:false`, then a comment';
for (const rest of ['transaction:FALSE', 'transaction:no', 'transaction:false;', 'transaction:false--why', 'transaction:true--why', 'lock:false', 'hello', 'transaction:false transaction:true']) {
  test(`S-005 AC-8: the marker option "${rest}" is refused`, () => {
    refuses(`-- migrate:up ${rest}\n${SAFE}\n-- migrate:down\n`, `1: ${OPTION}`);
  });
}

test('S-005 AC-8: an unknown option on a down marker is refused', () => {
  refuses(`-- migrate:up\n${SAFE}\n-- migrate:down transaction:no\n`, `3: ${OPTION}`);
});

test('S-005 AC-8: an option inside the comment after a marker, which dbmate obeys, is refused', () => {
  refuses(`-- migrate:up -- not transaction:false\n${SAFE}\n-- migrate:down\n`, `1: ${OPTION}`);
});

test('S-005 AC-8: a byte order mark before the up marker passes, as it does in dbmate', () => {
  passes(`\uFEFF-- migrate:up\n${SETS}\n${SAFE}\n-- migrate:down\n`);
});

test('S-005 AC-8: comments and blank lines around the markers pass, with Windows line ends too', () => {
  const sql = `-- a note\n\n-- migrate:up transaction:true -- why\n${SETS}\n${SAFE}\n\n-- migrate:down\n-- forward only\n\n`;

  passes(sql);
  passes(sql.replaceAll('\n', '\r\n'));
});

const dropColumn = (ignore) =>
  lint(`-- migrate:up\n${SETS}\n${ignore}\nALTER TABLE item DROP COLUMN name;\n-- migrate:down\n`);

test('S-005 AC-9: an ignore with its reason after two dashes suppresses the rule', () => {
  assert.deepEqual(dropColumn('-- squawk-ignore ban-drop-column -- the column is unused'), { status: 0, findings: [] });
});

test('S-005 AC-9: an ignore with a bare reason does not suppress the rule', () => {
  const result = dropColumn('-- squawk-ignore ban-drop-column the column is unused');

  assert.equal(result.status, 1);
  assert.deepEqual(rules(result), ['4: unused-ignore', '5: ban-drop-column']);
});

test('S-005: a Squawk that cannot start is a failure, never a pass', async () => {
  const { lintMigration } = await import('../../tools/lint-migrations.mjs');
  const sql = `-- migrate:up\n${SETS}\n${SAFE}\n-- migrate:down\n`;

  assert.throws(() => lintMigration(NAME, sql, join(ROOT, 'no-such-squawk')), /Squawk did not run/);
});

test('S-005: a Squawk that exits 0 without an answer is a failure, never a pass', async () => {
  const { readAnswer } = await import('../../tools/lint-migrations.mjs');

  assert.deepEqual(readAnswer(NAME, { status: 0, stdout: '[]', stderr: '' }), []);
  assert.throws(() => readAnswer(NAME, { status: 0, stdout: '', stderr: '' }), /Squawk did not run/);
  assert.throws(() => readAnswer(NAME, { status: 2, stdout: '[]', stderr: 'bad config' }), /bad config/);
});

test('S-005: no file, and a file that is not there, are failures', () => {
  assert.equal(node([TOOL]).status, 1);
  assert.equal(node([TOOL, 'no-such-migration.sql']).status, 1);
});
