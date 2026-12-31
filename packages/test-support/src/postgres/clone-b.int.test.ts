// The pair of clone-a.int.test.ts: both insert the same key, so they pass together only when each has its own database (T0-148).
import { expect, test } from 'vitest';
import { testDatabase } from './index.ts';

const database = await testDatabase();

test('G-032: this file starts from an unchanged clone', async () => {
  expect(await database.query('SELECT id FROM harness_item')).toEqual([]);

  await database.query('INSERT INTO harness_item (id, quantity) VALUES ($1, $2)', [1, 7]);

  expect(await database.query('SELECT id, quantity FROM harness_item')).toEqual([{ id: 1, quantity: 7 }]);
});
