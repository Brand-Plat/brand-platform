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
const BARE_INDEX = 'CREATE INDEX CONCURRENTLY item_name_idx ON item (name);';
const SAFE = 'CREATE TABLE item (id bigint PRIMARY KEY);';
const MISSING_OPTION = '`transaction:false` is missing from the up marker';
const NOT_ALONE = 'it must be the only statement of its section';

const node = (args) => spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout: 30_000 });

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

test('S-005 AC-7: Squawk asks for IF NOT EXISTS on a concurrent index, also when it is alone', () => {
  const result = lint(`-- migrate:up transaction:false\n${BARE_INDEX}\n-- migrate:down\n`);

  assert.equal(result.status, 1);
  assert.deepEqual(rules(result), ['2: prefer-robust-stmts']);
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

const ALONE = `-- migrate:up transaction:false\n${INDEX}\n-- migrate:down\n`;
const NO_TIMEOUTS = '-- migrate:up\nALTER TABLE item ADD COLUMN name text;\n-- migrate:down\n';

test('S-005 AC-7: a default section after a transaction:false section is linted by its own option', () => {
  assert.deepEqual(rules(lint(ALONE + NO_TIMEOUTS)).sort(), ['5: require-lock-timeout', '5: require-statement-timeout']);
});

test('S-005 AC-7: a default section before a transaction:false section is linted by its own option', () => {
  assert.deepEqual(rules(lint(NO_TIMEOUTS + ALONE)).sort(), ['2: require-lock-timeout', '2: require-statement-timeout']);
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

const OPTION =
  'marker: a marker line holds only the marker, then `transaction:true` or `transaction:false`, then a comment, with spaces or tabs between them';
for (const rest of ['transaction:FALSE', 'transaction:no', 'transaction:false;', 'transaction:false--why', 'transaction:true--why', 'lock:false', 'hello', 'transaction:false transaction:true']) {
  test(`S-005 AC-8: the marker option "${rest}" is refused`, () => {
    refuses(`-- migrate:up ${rest}\n${SAFE}\n-- migrate:down\n`, `1: ${OPTION}`);
  });
}

// JavaScript's \s takes each of these for a space; dbmate's Go pattern takes only space, tab, \n, \f and \r:
// https://pkg.go.dev/regexp/syntax
const NOT_SPACES = ['\u000b', '\u000c', '\u0085', '\u00a0', '\u1680', '\u2000', '\u200a', '\u2028', '\u2029', '\u202f', '\u205f', '\u3000', '\ufeff'];
const PLACES = {
  'between the dashes and an up marker': (space) => `--${space}migrate:up\n${SETS}\n${SAFE}\n-- migrate:down\n`,
  'between the dashes and a down marker': (space) => `-- migrate:up\n${SETS}\n${SAFE}\n--${space}migrate:down\n`,
  'between the marker and its option': (space) => `-- migrate:up${space}transaction:false\n${INDEX}\n-- migrate:down\n`,
  'between the option and a comment': (space) => `-- migrate:up transaction:false${space}-- why\n${INDEX}\n-- migrate:down\n`,
  'at the end of an up marker': (space) => `-- migrate:up transaction:false${space}\n${INDEX}\n-- migrate:down\n`,
  'at the end of a down marker': (space) => `-- migrate:up\n${SETS}\n${SAFE}\n-- migrate:down${space}\n`,
};
for (const [place, migration] of Object.entries(PLACES)) {
  test(`S-005 AC-8: every character that is not a space or a tab is refused ${place}`, () => {
    const folder = mkdtempSync(join(tmpdir(), 's-005-'));
    try {
      const files = NOT_SPACES.map((space) => join(folder, `${space.charCodeAt(0).toString(16).padStart(4, '0')}.sql`));
      files.forEach((file, index) => writeFileSync(file, migration(NOT_SPACES[index])));

      const run = node([TOOL, ...files]);

      const lines = run.stdout.split('\n');
      const accepted = files.filter((file) => !lines.some((line) => line.startsWith(file) && line.endsWith(OPTION)));
      assert.equal(run.status, 1);
      assert.deepEqual(accepted, []);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
}

for (const [name, line] of [
  ['an indented marker', ' -- migrate:down'],
  ['a marker split from its dashes', '--\nmigrate:down'],
  ['a marker after a lone carriage return', '-- a note\r-- migrate:down'],
  ['a marker with more letters', '-- migrate:downgrade'],
  ['a comment that names a marker', '-- see migrate:down'],
]) {
  test(`S-005 AC-8: ${name} is refused`, () => {
    const result = lint(`-- migrate:up\n${SETS}\n${SAFE}\n${line}\n`);

    assert.equal(result.status, 1);
    assert.ok(result.findings.some((finding) => finding.endsWith(OPTION)), result.findings.join('\n'));
  });
}

// Lines that name a marker and are none to dbmate: each is refused, and none may open or close a section (S-005 AC-6).
const MENTIONS = {
  'a comment': (marker) => `-- see ${marker}`,
  'a comment behind a statement': (marker) => `SELECT 1; -- see ${marker}`,
  'a string': (marker) => `SELECT '-- ${marker}';`,
  'an indented marker': (marker) => ` -- ${marker}`,
  'a marker with more letters': (marker) => `-- ${marker}grade`,
  'a marker with an option glued to it': (marker) => `-- ${marker}transaction:false`,
  'a marker after a non-breaking space': (marker) => `--\u00a0${marker}`,
  'a marker before a non-breaking space': (marker) => `-- ${marker}\u00a0`,
};
const DROPS = `-- migrate:up\n${SETS}\nDROP TABLE item;\n-- migrate:down\n`;
const marked = ({ findings }) => findings.filter((finding) => finding.endsWith(OPTION)).map((finding) => finding.split(':', 1)[0]);
const fromSquawk = (result) => rules(result).filter((rule) => !rule.endsWith(': marker'));

for (const [name, mention] of Object.entries(MENTIONS)) {
  test(`S-005 AC-6: ${name} that names the down marker does not end the up section`, () => {
    const result = lint(`-- migrate:up\n${SETS}\n${mention('migrate:down')}\nDROP TABLE item;\n-- migrate:down\n`);

    assert.equal(result.status, 1);
    assert.deepEqual(marked(result), ['4']);
    assert.deepEqual(fromSquawk(result), ['5: ban-drop-table']);
  });

  test(`S-005 AC-6: ${name} that names the up marker does not open a section in the down section`, () => {
    const result = lint(
      `-- migrate:up\n${SETS}\n${SAFE}\n-- migrate:down\n${mention('migrate:up')}\nDROP TABLE item;\n${DROPS}`,
    );

    assert.equal(result.status, 1);
    assert.deepEqual(marked(result), ['6']);
    assert.deepEqual(fromSquawk(result), ['11: ban-drop-table']);
  });

  test(`S-005 AC-6: ${name} that names the up marker does not open a section before the first one`, () => {
    const result = lint(`${mention('migrate:up')}\nDROP TABLE item;\n${DROPS}`);

    assert.equal(result.status, 1);
    assert.deepEqual(marked(result), ['1']);
    assert.deepEqual(fromSquawk(result), ['6: ban-drop-table']);
  });
}

test('S-005 AC-6: a real marker with a refused option still opens and ends its section', () => {
  const result = lint(`-- migrate:up lock:false\n${SETS}\nDROP TABLE item;\n-- migrate:down lock:false\nDROP TABLE other;\n`);

  assert.equal(result.status, 1);
  assert.deepEqual(marked(result), ['1', '5']);
  assert.deepEqual(fromSquawk(result), ['4: ban-drop-table']);
});

test('S-005 AC-8: a line before the first up marker that only looks blank is refused', () => {
  refuses(
    `\u00a0\n-- migrate:up\n${SETS}\n${SAFE}\n-- migrate:down\n`,
    '1: marker: a statement stands before the first up marker',
  );
});

test('S-005 AC-8: tabs, more than one space and none after the dashes pass, as they do in dbmate', () => {
  passes(`--migrate:up\t  transaction:false \t-- why\t\n${INDEX}\n--\t migrate:down \n`);
});

test('S-005 AC-8: an unknown option on a down marker is refused', () => {
  refuses(`-- migrate:up\n${SAFE}\n-- migrate:down transaction:no\n`, `3: ${OPTION}`);
});

test('S-005 AC-8: an option inside the comment after a marker, which dbmate obeys, is refused', () => {
  refuses(`-- migrate:up -- not transaction:false\n${SAFE}\n-- migrate:down\n`, `1: ${OPTION}`);
});

test('S-005 AC-8: a byte order mark before the up marker passes, as it does in dbmate', () => {
  passes(`\uFEFF-- migrate:up\n${SETS}\n${SAFE}\n-- migrate:down\n`);
});

const COMMENTED = `-- a note\n\n-- migrate:up transaction:true -- why\n${SETS}\n${SAFE}\n\n-- migrate:down\n-- forward only\n\n`;

test('S-005 AC-8: comments and blank lines around the markers pass', () => {
  passes(COMMENTED);
});

test('S-005 AC-8: comments and blank lines around the markers pass with Windows line ends', () => {
  passes(COMMENTED.replaceAll('\n', '\r\n'));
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

// Comments that silence a check: the gaps the report leaves to T0-023 (spikes/s-005/REPORT.md)
test('S-005 AC-9: squawk-ignore-file with no rule names silences every rule', () => {
  passes('-- migrate:up\n-- squawk-ignore-file\nDROP TABLE item;\n-- migrate:down\n');
});

test('S-005 AC-9: an ignore that names the concurrent-index rule silences it', () => {
  passes(
    `-- migrate:up\n${SETS}\n-- squawk-ignore ban-concurrent-index-creation-in-transaction\n${INDEX}\n-- migrate:down\n`,
  );
});

test('S-005 AC-9: squawk-disable-assume-in-transaction silences the concurrent-index rule', () => {
  passes(`-- migrate:up\n-- squawk-disable-assume-in-transaction\n${SETS}\n${INDEX}\n-- migrate:down\n`);
});

/**
 * Runs the tool with another program in Squawk's place, under the tool's own options (S-005). `limit` shortens the time
 * limit the tool sets, for a program that never answers; any other needs the full one, because a busy machine starts slowly.
 */
function lintWith(program, args, limit) {
  const preload = `import childProcess from 'node:child_process';
    import { syncBuiltinESMExports } from 'node:module';
    const real = childProcess.spawnSync;
    childProcess.spawnSync = (_squawk, _args, options) =>
      real(${JSON.stringify(program)}, ${JSON.stringify(args)}, { ...options, timeout: options.timeout && ${limit ?? 'options.timeout'} });
    syncBuiltinESMExports();`;
  const sql = `-- migrate:up\n${SETS}\n${SAFE}\n-- migrate:down\n`;
  return withFile(sql, (file) => node(['--import', `data:text/javascript,${encodeURIComponent(preload)}`, TOOL, file]));
}

test('S-005: an empty list of findings from Squawk is a pass', () => {
  const run = lintWith(process.execPath, ['-e', 'console.log("[]")']);

  assert.deepEqual([run.status, run.stderr], [0, '']);
});

for (const [name, program, args, reason, limit] of [
  ['cannot start', join(ROOT, 'no-such-squawk'), [], /Squawk did not run on .*ENOENT/],
  ['exits 0 without an answer', process.execPath, ['-e', ''], /Squawk did not run on .*\.sql: \n$/],
  ['fails with an empty answer', process.execPath, ['-e', 'console.log("[]"); console.error("bad config"); process.exitCode = 2'], /Squawk did not run on .*bad config/],
  ['hangs', process.execPath, ['-e', 'setTimeout(() => {}, 20_000)'], /Squawk did not run on .*ETIMEDOUT/, 500],
]) {
  test(`S-005: a Squawk that ${name} is a failure, never a pass`, () => {
    const run = lintWith(program, args, limit);

    assert.equal(run.status, 1);
    assert.match(run.stderr, reason);
  });
}

test('S-005: a run with no file is refused and shows the usage', () => {
  const run = node([TOOL]);

  assert.equal(run.status, 1);
  assert.match(run.stderr, /^lint-migrations: usage: /);
});

test('S-005: a file that is not there is a failure that names it', () => {
  const run = node([TOOL, 'no-such-migration.sql']);

  assert.equal(run.status, 1);
  assert.match(run.stderr, /^lint-migrations: ENOENT.*no-such-migration\.sql/);
});
