import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { getContainerRuntimeClient } from 'testcontainers';
import { expect, inject, onTestFinished, test } from 'vitest';
import { testDatabase } from './index.ts';
import { CONNECT_TIMEOUT, MAINTENANCE_DATABASE, POSTGRES_IMAGE, withClient } from './server.ts';

const PACKAGE = fileURLToPath(new URL('../..', import.meta.url));
const database = await testDatabase();

/** A connection to this file's clone that closes when the test ends, passed or failed (G-032). */
async function openClient(): Promise<pg.Client> {
  const client = new pg.Client({
    connectionString: database.connectionString,
    connectionTimeoutMillis: CONNECT_TIMEOUT,
  });
  onTestFinished(() => client.end());
  await client.connect();
  return client;
}

test('G-032: the server is PostgreSQL 17', async () => {
  const rows = await database.query("SELECT current_setting('server_version_num')::integer / 10000 AS major");

  expect(rows).toEqual([{ major: 17 }]);
});

const LIMITS = `SELECT current_setting('statement_timeout') AS statement, current_setting('lock_timeout') AS lock,
  current_setting('idle_in_transaction_session_timeout') AS idle`;

test('G-032: a statement, a lock wait and an idle transaction in a clone have a time limit', async () => {
  const rows = await database.query(LIMITS);

  expect(rows).toEqual([{ statement: '5s', lock: '2s', idle: '15s' }]);
});

test('G-032: the setup has the time limits of a migration', async () => {
  const { rows } = await withClient(inject('postgres'), MAINTENANCE_DATABASE, (client) => client.query(LIMITS));

  expect(rows).toEqual([{ statement: '1min', lock: '5s', idle: '15s' }]);
});

test('G-032: a statement that waits for a lock another connection holds is ended', async () => {
  const holder = await openClient();
  await holder.query('BEGIN');
  await holder.query('LOCK TABLE harness_item');

  await expect(database.query('SELECT id FROM harness_item')).rejects.toThrow('due to lock timeout');
});

test('G-032: a query that holds two statements is refused, and neither runs', async () => {
  await expect(
    database.query('CREATE TABLE harness_second (id integer); SELECT id FROM harness_second'),
  ).rejects.toThrow('cannot insert multiple commands');

  expect(await database.query("SELECT to_regclass('harness_second') AS found")).toEqual([{ found: null }]);
});

test('G-032: the server runs the pinned image', async () => {
  const { container } = await getContainerRuntimeClient();
  const { port } = inject('postgres');

  const running = await container.list();
  const server = running.find((info) => info.Ports.some((binding) => binding.PublicPort === port));
  const inspected = await container.inspect(container.getById(server?.Id ?? 'none'));

  expect(inspected.Config.Image).toBe(POSTGRES_IMAGE);
});

test('G-032: the cleanup container is pinned by digest', () => {
  expect(process.env.RYUK_CONTAINER_IMAGE).toMatch(/^testcontainers\/ryuk@sha256:[0-9a-f]{64}$/);
});

test('G-032: the connection string leads to the clone that query uses', async () => {
  const client = await openClient();

  const { rows } = await client.query('SELECT current_database() AS name');

  expect(rows).toEqual(await database.query('SELECT current_database() AS name'));
});

test('G-032: no test can open the template', async () => {
  const server = inject('postgres');

  await expect(withClient(server, server.template, (client) => client.query('SELECT 1'))).rejects.toThrow(
    'not currently accepting connections',
  );
});

test('G-032: a clone carries the setup the template received', async () => {
  const { template } = inject('postgres');

  expect(await database.query('SELECT database_name AS name FROM harness_setup')).toEqual([{ name: template }]);
  expect(await database.query('SELECT current_database() AS name')).not.toEqual([{ name: template }]);
});

test('G-032: every file uses the server global setup started', async () => {
  const { systemIdentifier } = inject('postgres');

  const rows = await database.query('SELECT system_identifier::text AS id FROM pg_control_system()');

  expect(rows).toEqual([{ id: systemIdentifier }]);
});

// G-032: a run of its own, with its own PostgreSQL, because a failing test cannot be part of a green run
test('G-032: a test that violates a check constraint fails the run', { timeout: 120_000 }, () => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('VITEST')));

  const run = spawnSync(
    process.execPath,
    ['node_modules/vitest/vitest.mjs', 'run', '--config', 'test/fixtures/vitest.fixture.config.mjs'],
    { cwd: PACKAGE, encoding: 'utf8', timeout: 110_000, env: { ...env, NO_COLOR: '1' } },
  );

  const output = `${run.stdout}${run.stderr}`;
  expect(run.status, output).toBe(1);
  expect(output).toContain('violates check constraint "harness_item_quantity_positive"');
  expect(output).toMatch(/Tests\s+1 failed \(1\)/);
});
