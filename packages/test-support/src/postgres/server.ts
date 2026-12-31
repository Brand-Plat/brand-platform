import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { GenericContainer, Wait } from 'testcontainers';

/** postgres:17, read on Docker Hub on 2026-12-31. T0-023 moves the pin to `.squawk.toml`. */
export const POSTGRES_IMAGE = 'postgres@sha256:00bac32e99d4924150fa2a55aa5ae7ef0cea493b04f9484af55219ca20152a57';

const PORT = 5432;
const USER = 'postgres';
/** The database that is always there: a connection needs one, also to create or change another. */
export const MAINTENANCE_DATABASE = 'postgres';
const TEMPLATE = 'harness_template';
const MILLISECONDS = 1_000;
/** A connection attempt is given up after this long (docs/architecture/CONSISTENCY_AND_SAGAS.md section 8). */
export const CONNECT_TIMEOUT = 10 * MILLISECONDS;
/** The server's own limits, so every connection to a clone has the product's (docs/product/CONFIG_CATALOGUE.md, DB_*). */
const RUNTIME_LIMITS = ['statement_timeout=5s', 'lock_timeout=2s', 'idle_in_transaction_session_timeout=15s'];
/** Creating databases and tables has a migration's limits instead (docs/architecture/MIGRATIONS.md). */
const SETUP_LIMITS = '-c statement_timeout=60s -c lock_timeout=5s';
/** What Testcontainers throws when it finds no Docker (T0-148); tests/test-stack/docker-missing.test.mjs fails if it changes. */
const NO_DOCKER = 'Could not find a working container runtime strategy';

/** Where a run's one PostgreSQL listens, and the database each test file clones. Plain data: Vitest copies it to workers. */
export interface PostgresServer {
  readonly host: string;
  readonly port: number;
  readonly password: string;
  readonly template: string;
  /** PostgreSQL's own id of this server, so a test can tell that no other one was started (G-032). */
  readonly systemIdentifier: string;
}

interface RunningContainer {
  getHost(): string;
  getMappedPort(port: number): number;
  stop(): Promise<unknown>;
}

/** The connection URL of one database on the server. */
export function connectionString(server: PostgresServer, database: string): string {
  return `postgres://${USER}:${server.password}@${server.host}:${server.port}/${database}`;
}

/**
 * Runs setup `work` on one connection to `database` and closes it, because PostgreSQL copies no database that is in use.
 */
export async function withClient<T>(
  server: PostgresServer,
  database: string,
  work: (client: pg.Client) => Promise<T>,
): Promise<T> {
  const client = new pg.Client({
    connectionString: connectionString(server, database),
    connectionTimeoutMillis: CONNECT_TIMEOUT,
    options: SETUP_LIMITS,
  });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

// The image's setup phase listens only on the socket, so asking over TCP waits for the real server:
// https://github.com/docker-library/postgres/blob/master/docker-entrypoint.sh
function runContainer(password: string): Promise<RunningContainer> {
  return new GenericContainer(POSTGRES_IMAGE)
    .withEnvironment({ POSTGRES_PASSWORD: password })
    .withCommand(['postgres', ...RUNTIME_LIMITS.flatMap((limit) => ['-c', limit])])
    .withExposedPorts(PORT)
    .withHealthCheck({
      test: ['CMD-SHELL', `pg_isready -h 127.0.0.1 -U ${USER}`],
      interval: MILLISECONDS,
      timeout: 5 * MILLISECONDS,
      retries: 60,
    })
    .withWaitStrategy(Wait.forHealthCheck())
    .start();
}

function startError(cause: unknown): Error {
  if (cause instanceof Error && cause.message.includes(NO_DOCKER)) {
    return new Error('pnpm test:int needs Docker running: start Docker and run it again', { cause });
  }
  return new Error('the test PostgreSQL did not start', { cause });
}

async function createTemplate(server: PostgresServer, setupSql: readonly string[]): Promise<string> {
  await withClient(server, MAINTENANCE_DATABASE, (client) => client.query(`CREATE DATABASE ${TEMPLATE}`));
  await withClient(server, TEMPLATE, async (client) => {
    for (const sql of setupSql) await client.query(sql);
  });
  return withClient(server, MAINTENANCE_DATABASE, async (client) => {
    await client.query(`ALTER DATABASE ${TEMPLATE} WITH ALLOW_CONNECTIONS false`);
    const { rows } = await client.query<{ id: string }>(
      'SELECT system_identifier::text AS id FROM pg_control_system()',
    );
    return rows[0]?.id ?? '';
  });
}

/**
 * Starts the run's PostgreSQL and applies `setupSql`, in order, to the template database. Throws an error that names
 * Docker when there is none. The caller stops the server; Testcontainers removes it if the run is killed.
 */
export async function startPostgres(
  setupSql: readonly string[],
  run: (password: string) => Promise<RunningContainer> = runContainer,
): Promise<{ readonly server: PostgresServer; readonly stop: () => Promise<void> }> {
  const password = randomBytes(16).toString('hex');
  const container = await run(password).catch((error: unknown) => {
    throw startError(error);
  });
  const stop = async (): Promise<void> => {
    await container.stop();
  };
  try {
    const address = { host: container.getHost(), port: container.getMappedPort(PORT), password, template: TEMPLATE };
    const systemIdentifier = await createTemplate({ ...address, systemIdentifier: '' }, setupSql);
    return { server: { ...address, systemIdentifier }, stop };
  } catch (error) {
    await stop().catch((stopError: unknown) => {
      const message = 'the test PostgreSQL did not start, and its container could not be stopped';
      throw new AggregateError([error, stopError], message, { cause: error });
    });
    throw error;
  }
}
