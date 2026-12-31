import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { afterAll, inject } from 'vitest';
import { CONNECT_TIMEOUT, connectionString, type PostgresServer, withClient } from './server.ts';

declare module 'vitest' {
  interface ProvidedContext {
    /** Set by tools/test/int-global-setup.mjs, which only `pnpm test:int` runs (G-032). */
    postgres: PostgresServer;
  }
}

/** One test file's own PostgreSQL database (docs/testing/TEST_INFRASTRUCTURE.md section 2). */
export interface TestDatabase {
  readonly connectionString: string;
  /** Runs one statement in a transaction of its own (R-TEST-022) and returns its rows; a database error is thrown. */
  query(text: string, values?: readonly unknown[]): Promise<Record<string, unknown>[]>;
}

/**
 * Clones the template database for the calling test file: `const database = await testDatabase()` at its top. The
 * connections close after the file; the clone goes with the server.
 */
export async function testDatabase(): Promise<TestDatabase> {
  const server = inject('postgres');
  const name = `test_${randomBytes(8).toString('hex')}`;
  await withClient(server, 'postgres', (client) => client.query(`CREATE DATABASE ${name} TEMPLATE ${server.template}`));
  const url = connectionString(server, name);
  const pool = new pg.Pool({ connectionString: url, connectionTimeoutMillis: CONNECT_TIMEOUT });
  afterAll(() => pool.end());
  return {
    connectionString: url,
    query: async (text, values = []) => (await pool.query(text, [...values])).rows,
  };
}
