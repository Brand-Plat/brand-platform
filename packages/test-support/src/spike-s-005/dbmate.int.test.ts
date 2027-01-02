// Spike S-005: what the pinned dbmate does with our migration rules, on real PostgreSQL. These tests record facts; the
// founder decides from spikes/s-005/REPORT.md. This branch is never merged (factory/decisions/FD-001.md item 11).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { expect, onTestFinished, test } from 'vitest';
import { type TestDatabase, testDatabase } from '../postgres/index.ts';
import { CONNECT_TIMEOUT } from '../postgres/server.ts';

const DBMATE = fileURLToPath(new URL('../../../../node_modules/dbmate/dist/cli.js', import.meta.url));
const REFUSED = 2;
const VERSION = '20270101000000';
const NEXT_VERSION = '20270101000001';
const SETS = "SET lock_timeout = '5s';\nSET statement_timeout = '60s';";
const DOWN = '-- migrate:down';
const INDEX = 'CREATE INDEX CONCURRENTLY item_name_idx ON item (name);';
const SAFE_INDEX = 'CREATE INDEX CONCURRENTLY IF NOT EXISTS item_name_idx ON item (name);';
const PROBE = `CREATE TABLE probe AS SELECT current_setting('lock_timeout') AS lock,
  current_setting('statement_timeout') AS statement;`;
const IN_TRANSACTION = 'CREATE INDEX CONCURRENTLY cannot run inside a transaction block';
const HEADER = `-- migrate:up
-- change: CHG-0001-first-table
-- phase: expand            -- expand | migrate | contract
-- stage: 0
-- requires:                -- migration ids that must already be deployed
-- risk: low                -- low | medium | high
${SETS}`;

interface Outcome {
  readonly status: number | null;
  readonly output: string;
}

interface Limits {
  readonly lock: string;
  readonly statement: string;
}

function migrate(database: TestDatabase, sql: string, limits?: Limits, next?: string): Outcome {
  const folder = mkdtempSync(join(tmpdir(), 's-005-'));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  writeFileSync(join(folder, `${VERSION}_spike.sql`), sql);
  if (next) writeFileSync(join(folder, `${NEXT_VERSION}_next.sql`), next);
  const url = new URL(database.connectionString);
  url.searchParams.set('sslmode', 'disable');
  if (limits) {
    url.searchParams.set('lock_timeout', limits.lock);
    url.searchParams.set('statement_timeout', limits.statement);
  }
  const run = spawnSync(
    process.execPath,
    [DBMATE, '--url', url.href, '--migrations-dir', folder, '--no-dump-schema', 'migrate'],
    { cwd: folder, encoding: 'utf8', timeout: 15_000 },
  );
  return { status: run.status, output: `${run.stdout}${run.stderr}` };
}

const tableExists = async (database: TestDatabase, name: string): Promise<boolean> =>
  (await database.query('SELECT to_regclass($1) IS NOT NULL AS found', [name]))[0]?.found === true;

async function versions(database: TestDatabase): Promise<unknown[]> {
  if (!(await tableExists(database, 'schema_migrations'))) return [];
  return (await database.query('SELECT version FROM schema_migrations')).map((row) => row.version);
}

const indexState = (database: TestDatabase): Promise<Record<string, unknown>[]> =>
  database.query(
    "SELECT indisvalid AS valid, indisready AS ready FROM pg_index WHERE indexrelid = to_regclass('item_name_idx')",
  );

const createItem = (database: TestDatabase): Promise<unknown> =>
  database.query('CREATE TABLE item (id bigint PRIMARY KEY, name text)');

/** A concurrent index waits for older transactions: https://www.postgresql.org/docs/17/sql-createindex.html */
async function blockIndexBuild(database: TestDatabase): Promise<() => Promise<unknown>> {
  const client = new pg.Client({
    connectionString: database.connectionString,
    connectionTimeoutMillis: CONNECT_TIMEOUT,
  });
  onTestFinished(() => client.end());
  await client.connect();
  await client.query('BEGIN');
  await client.query("INSERT INTO item (id, name) VALUES (1, 'synthetic')");
  return () => client.query('ROLLBACK');
}

const headerDb = await testDatabase();
const noDownDb = await testDatabase();
const earlyStatementDb = await testDatabase();
const earlyDownDb = await testDatabase();
const secondDownDb = await testDatabase();
const rollbackDb = await testDatabase();
const aloneDb = await testDatabase();
const controlDb = await testDatabase();
const oneSectionDb = await testDatabase();
const sectionsDb = await testDatabase();
const sectionsProbeDb = await testDatabase();
const urlDb = await testDatabase();
const urlProbeDb = await testDatabase();
const urlZeroDb = await testDatabase();
const lockDb = await testDatabase();
const statementDb = await testDatabase();
const recoveryDb = await testDatabase();
const commentDb = await testDatabase();
const urlReplacedDb = await testDatabase();
const gluedDb = await testDatabase();
const markDb = await testDatabase();
const spacesDb = await testDatabase();
const commentSpaceDb = await testDatabase();
const markerSpaceDb = await testDatabase();
const upperCaseDb = await testDatabase();
const blockCommentDb = await testDatabase();
const twoFilesDb = await testDatabase();
const mentionsDb = await testDatabase();
const bareDb = await testDatabase();

test('S-005 AC-1: our header and an empty down section apply and are recorded', async () => {
  const run = migrate(headerDb, `${HEADER}\nCREATE TABLE first (id bigint);\n\n${DOWN}\n`);

  expect(run.status, run.output).toBe(0);
  expect(await tableExists(headerDb, 'first')).toBe(true);
  expect(await versions(headerDb)).toEqual([VERSION]);
});

test('S-005 AC-1: a file with no down marker is refused and applies nothing', async () => {
  const run = migrate(noDownDb, `${HEADER}\nCREATE TABLE first (id bigint);\n`);

  expect(run.status).toBe(REFUSED);
  expect(run.output).toContain("define a down block with '-- migrate:down'");
  expect(await tableExists(noDownDb, 'first')).toBe(false);
  expect(await versions(noDownDb)).toEqual([]);
});

test('S-005 AC-1: a statement before the first up marker is refused', async () => {
  const run = migrate(
    earlyStatementDb,
    `CREATE TABLE early (id bigint);\n-- migrate:up\nCREATE TABLE first (id bigint);\n${DOWN}\n`,
  );

  expect(run.status).toBe(REFUSED);
  expect(run.output).toContain("does not support statements preceding the '-- migrate:up' block");
  expect(await tableExists(earlyStatementDb, 'early')).toBe(false);
  expect(await tableExists(earlyStatementDb, 'first')).toBe(false);
  expect(await versions(earlyStatementDb)).toEqual([]);
});

test('S-005 AC-1: a down marker before the up marker is ignored when another down marker follows', async () => {
  const run = migrate(earlyDownDb, `${DOWN}\n-- migrate:up\nCREATE TABLE first (id bigint);\n${DOWN}\n`);

  expect(run.status, run.output).toBe(0);
  expect(await tableExists(earlyDownDb, 'first')).toBe(true);
  expect(await versions(earlyDownDb)).toEqual([VERSION]);
});

test('S-005 AC-1: a second down marker with no up marker of its own is refused', async () => {
  const run = migrate(secondDownDb, `-- migrate:up\nCREATE TABLE first (id bigint);\n${DOWN}\n${DOWN}\n`);

  expect(run.status).toBe(REFUSED);
  expect(run.output).toContain("requires every '-- migrate:down' to be preceded by a '-- migrate:up'");
  expect(await tableExists(secondDownDb, 'first')).toBe(false);
});

test('S-005 AC-1: a byte order mark before the up marker is accepted', async () => {
  const run = migrate(markDb, `\uFEFF-- migrate:up\nCREATE TABLE first (id bigint);\n${DOWN}\n`);

  expect(run.status, run.output).toBe(0);
  expect(await versions(markDb)).toEqual([VERSION]);
});

test('S-005 AC-1: a block comment before the up marker is refused as a statement', async () => {
  const run = migrate(blockCommentDb, `/* a note */\n-- migrate:up\nCREATE TABLE first (id bigint);\n${DOWN}\n`);

  expect(run.status).toBe(REFUSED);
  expect(run.output).toContain("does not support statements preceding the '-- migrate:up' block");
});

test('S-005 AC-1: a non-breaking space inside the up marker hides the marker', async () => {
  const run = migrate(markerSpaceDb, `--\u00a0migrate:up\nCREATE TABLE first (id bigint);\n${DOWN}\n`);

  expect(run.status).toBe(REFUSED);
  expect(await tableExists(markerSpaceDb, 'first')).toBe(false);
});

test('S-005 AC-1: a line that only names the down marker does not end the up section', async () => {
  const mentions = [
    '-- see migrate:down',
    'SELECT 1; -- see migrate:down',
    "SELECT '-- migrate:down';",
    ' -- migrate:down',
    '-- migrate:downgrade',
    '-- migrate:downtransaction:false',
    '--\u00a0migrate:down',
    '-- migrate:down\u00a0',
  ].join('\n');

  const run = migrate(mentionsDb, `-- migrate:up\n${mentions}\nCREATE TABLE first (id bigint);\n${DOWN}\n`);

  expect(run.status, run.output).toBe(0);
  expect(await tableExists(mentionsDb, 'first')).toBe(true);
});

test('S-005 AC-2: a failed migration leaves nothing behind', async () => {
  const run = migrate(rollbackDb, `${HEADER}\nCREATE TABLE first (id bigint);\nSELECT 1 / 0;\n${DOWN}\n`);

  expect(run.status).toBe(REFUSED);
  expect(run.output).toContain('division by zero');
  expect(await tableExists(rollbackDb, 'first')).toBe(false);
  expect(await versions(rollbackDb)).toEqual([]);
});

test('S-005 AC-3: a concurrent index alone under transaction:false applies and is valid', async () => {
  await createItem(aloneDb);

  const run = migrate(aloneDb, `-- migrate:up transaction:false\n${INDEX}\n${DOWN}\n`);

  expect(run.status, run.output).toBe(0);
  expect(await indexState(aloneDb)).toEqual([{ valid: true, ready: true }]);
  expect(await versions(aloneDb)).toEqual([VERSION]);
});

test('S-005 AC-3: the same file without the option fails', async () => {
  await createItem(controlDb);

  const run = migrate(controlDb, `-- migrate:up\n${INDEX}\n${DOWN}\n`);

  expect(run.status).toBe(REFUSED);
  expect(run.output).toContain(IN_TRANSACTION);
  expect(await indexState(controlDb)).toEqual([]);
});

test('S-005 AC-3: dbmate obeys an option inside the comment after a marker', async () => {
  await createItem(commentDb);

  const run = migrate(commentDb, `-- migrate:up -- not transaction:false\n${INDEX}\n${DOWN}\n`);

  expect(run.status, run.output).toBe(0);
  expect(await indexState(commentDb)).toEqual([{ valid: true, ready: true }]);
});

test('S-005 AC-3: dbmate does not read the option when a comment is glued to it', async () => {
  await createItem(gluedDb);

  const run = migrate(gluedDb, `-- migrate:up transaction:false--why\n${INDEX}\n${DOWN}\n`);

  expect(run.status).toBe(REFUSED);
  expect(run.output).toContain(IN_TRANSACTION);
});

test('S-005 AC-3: dbmate does not read the option when a non-breaking space follows it', async () => {
  await createItem(commentSpaceDb);

  const run = migrate(commentSpaceDb, `-- migrate:up transaction:false\u00a0-- why\n${INDEX}\n${DOWN}\n`);

  expect(run.status).toBe(REFUSED);
  expect(run.output).toContain(IN_TRANSACTION);
});

test('S-005 AC-3: dbmate does not read the option in capitals', async () => {
  await createItem(upperCaseDb);

  const run = migrate(upperCaseDb, `-- migrate:up transaction:FALSE\n${INDEX}\n${DOWN}\n`);

  expect(run.status).toBe(REFUSED);
  expect(run.output).toContain(IN_TRANSACTION);
});

test('S-005 AC-3: dbmate reads the option between tabs and spaces, with Windows line ends', async () => {
  await createItem(spacesDb);

  const run = migrate(
    spacesDb,
    `  -- a note\r\n\t\r\n--migrate:up\t  transaction:false \t-- why\t\r\n${INDEX}\r\n--\t migrate:down \r\n`,
  );

  expect(run.status, run.output).toBe(0);
  expect(await indexState(spacesDb)).toEqual([{ valid: true, ready: true }]);
});

test('S-005 AC-4a: both SETs and the index in one transaction:false section fail', async () => {
  await createItem(oneSectionDb);

  const run = migrate(oneSectionDb, `-- migrate:up transaction:false\n${SETS}\n${INDEX}\n${DOWN}\n`);

  expect(run.status).toBe(REFUSED);
  expect(run.output).toContain(IN_TRANSACTION);
  expect(await versions(oneSectionDb)).toEqual([]);
});

const inSections = (statement: string): string =>
  ["SET lock_timeout = '5s';", "SET statement_timeout = '60s';", statement]
    .map((sql) => `-- migrate:up transaction:false\n${sql}\n${DOWN}\n`)
    .join('');

test('S-005 AC-4b: the SETs and the index in sections of their own apply', async () => {
  await createItem(sectionsDb);

  const run = migrate(sectionsDb, inSections(INDEX));

  expect(run.status, run.output).toBe(0);
  expect(await indexState(sectionsDb)).toEqual([{ valid: true, ready: true }]);
});

test('S-005 AC-4b: a limit set in one section is in force in a later one', async () => {
  const run = migrate(sectionsProbeDb, inSections(PROBE));

  expect(run.status, run.output).toBe(0);
  expect(await sectionsProbeDb.query('SELECT lock, statement FROM probe')).toEqual([{ lock: '5s', statement: '1min' }]);
});

test('S-005 AC-4c: the index alone applies with both limits in the connection URL', async () => {
  await createItem(urlDb);

  const run = migrate(urlDb, `-- migrate:up transaction:false\n${INDEX}\n${DOWN}\n`, {
    lock: '5s',
    statement: '60s',
  });

  expect(run.status, run.output).toBe(0);
  expect(await indexState(urlDb)).toEqual([{ valid: true, ready: true }]);
});

test('S-005 AC-4c: limits in the connection URL are in force', async () => {
  const run = migrate(urlProbeDb, `-- migrate:up transaction:false\n${PROBE}\n${DOWN}\n`, {
    lock: '5s',
    statement: '60s',
  });

  expect(run.status, run.output).toBe(0);
  expect(await urlProbeDb.query('SELECT lock, statement FROM probe')).toEqual([{ lock: '5s', statement: '1min' }]);
});

test('S-005 AC-4c: statement_timeout=0 in the connection URL turns the server limit off', async () => {
  const run = migrate(urlZeroDb, `-- migrate:up transaction:false\n${PROBE}\n${DOWN}\n`, {
    lock: '5s',
    statement: '0',
  });

  expect(run.status, run.output).toBe(0);
  expect(await urlZeroDb.query('SELECT lock, statement FROM probe')).toEqual([{ lock: '5s', statement: '0' }]);
});

test('S-005 AC-4c: SETs of an earlier default section replace the limits of the connection URL', async () => {
  const run = migrate(
    urlReplacedDb,
    `-- migrate:up\n${SETS}\n${DOWN}\n-- migrate:up transaction:false\n${PROBE}\n${DOWN}\n`,
    { lock: '30s', statement: '0' },
  );

  expect(run.status, run.output).toBe(0);
  expect(await urlReplacedDb.query('SELECT lock, statement FROM probe')).toEqual([{ lock: '5s', statement: '1min' }]);
});

test('S-005 AC-4c: SETs of an earlier migration replace the limits of the connection URL in the same run', async () => {
  const run = migrate(
    twoFilesDb,
    `-- migrate:up\n${SETS}\n${DOWN}\n`,
    { lock: '30s', statement: '0' },
    `-- migrate:up transaction:false\n${PROBE}\n${DOWN}\n`,
  );

  expect(run.status, run.output).toBe(0);
  expect(await versions(twoFilesDb)).toEqual([VERSION, NEXT_VERSION]);
  expect(await twoFilesDb.query('SELECT lock, statement FROM probe')).toEqual([{ lock: '5s', statement: '1min' }]);
});

test.for([
  { name: 'lock_timeout', database: lockDb, limits: { lock: '500ms', statement: '0' } },
  { name: 'statement_timeout', database: statementDb, limits: { lock: '0', statement: '500ms' } },
])(
  'S-005 AC-5: an index build $name ends stays invalid, and IF NOT EXISTS records it as done',
  async ({ name, database, limits }) => {
    const sql = `-- migrate:up transaction:false\n${SAFE_INDEX}\n${DOWN}\n`;
    await createItem(database);
    const release = await blockIndexBuild(database);

    const stopped = migrate(database, sql, limits);

    expect(stopped.status).toBe(REFUSED);
    expect(stopped.output).toContain(name === 'lock_timeout' ? 'due to lock timeout' : 'due to statement timeout');
    expect(await versions(database)).toEqual([]);
    expect(await indexState(database)).toEqual([{ valid: false, ready: false }]);

    await release();
    const again = migrate(database, sql, limits);

    expect(again.status, again.output).toBe(0);
    expect(await versions(database)).toEqual([VERSION]);
    expect(await indexState(database)).toEqual([{ valid: false, ready: false }]);
  },
);

test('S-005 AC-5: without IF NOT EXISTS a second run over the invalid index is refused', async () => {
  const sql = `-- migrate:up transaction:false\n${INDEX}\n${DOWN}\n`;
  await createItem(bareDb);
  const release = await blockIndexBuild(bareDb);
  expect(migrate(bareDb, sql, { lock: '500ms', statement: '0' }).status).toBe(REFUSED);
  await release();

  const again = migrate(bareDb, sql, { lock: '5s', statement: '0' });

  expect(again.status).toBe(REFUSED);
  expect(again.output).toContain('relation "item_name_idx" already exists');
  expect(await versions(bareDb)).toEqual([]);
  expect(await indexState(bareDb)).toEqual([{ valid: false, ready: false }]);
});

test('S-005 AC-5: after the invalid index is dropped, the same migration builds a valid one', async () => {
  const sql = `-- migrate:up transaction:false\n${SAFE_INDEX}\n${DOWN}\n`;
  await createItem(recoveryDb);
  const release = await blockIndexBuild(recoveryDb);
  expect(migrate(recoveryDb, sql, { lock: '500ms', statement: '0' }).status).toBe(REFUSED);
  await release();
  await recoveryDb.query('DROP INDEX item_name_idx');

  const run = migrate(recoveryDb, sql, { lock: '5s', statement: '0' });

  expect(run.status, run.output).toBe(0);
  expect(await indexState(recoveryDb)).toEqual([{ valid: true, ready: true }]);
  expect(await versions(recoveryDb)).toEqual([VERSION]);
});
