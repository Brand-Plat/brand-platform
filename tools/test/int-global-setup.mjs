// Vitest's global setup for the integration tests (G-032): starts the run's PostgreSQL, tells the test files where it
// is, and stops it at the end.
import { startPostgres } from '../../packages/test-support/src/postgres/server.ts';

// What the template database holds, in order; T0-023 puts its migrations here. harness_setup records the database this
// ran in, and every clone carries the row.
const SETUP_SQL = [`
  CREATE TABLE harness_item (
    id integer PRIMARY KEY,
    quantity integer NOT NULL,
    CONSTRAINT harness_item_quantity_positive CHECK (quantity > 0)
  );
  CREATE TABLE harness_setup (database_name text NOT NULL);
  INSERT INTO harness_setup (database_name) SELECT current_database();
`];

export default async function setup(project) {
  const { server, stop } = await startPostgres(SETUP_SQL);
  project.provide('postgres', server);
  return stop;
}
