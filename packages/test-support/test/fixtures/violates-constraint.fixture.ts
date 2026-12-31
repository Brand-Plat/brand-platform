// Must fail: harness.int.test.ts runs it alone and checks that it does (G-032). Its name keeps it out of every other run.
import { test } from 'vitest';
import { testDatabase } from '../../src/postgres/index.ts';

const database = await testDatabase();

test('G-032: stores a quantity the check constraint refuses', async () => {
  await database.query('INSERT INTO harness_item (id, quantity) VALUES ($1, $2)', [1, 0]);
});
