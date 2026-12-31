import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, inject, test } from 'vitest';
import { testDatabase } from './index.ts';

const PACKAGE = fileURLToPath(new URL('../..', import.meta.url));
const database = await testDatabase();

test('G-032: the server is PostgreSQL 17', async () => {
  const rows = await database.query("SELECT current_setting('server_version_num')::integer / 10000 AS major");

  expect(rows).toEqual([{ major: 17 }]);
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
    { cwd: PACKAGE, encoding: 'utf8', env: { ...env, NO_COLOR: '1' } },
  );

  const output = `${run.stdout}${run.stderr}`;
  expect(run.status, output).toBe(1);
  expect(output).toContain('violates check constraint "harness_item_quantity_positive"');
  expect(output).toMatch(/Tests\s+1 failed \(1\)/);
});
