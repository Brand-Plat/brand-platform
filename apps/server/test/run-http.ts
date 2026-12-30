import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { type Operation, operations } from '@repo/contracts';
import { startTelemetry } from '@repo/telemetry';
import { type Parts, shippedParts } from '../src/composition-root.ts';
import { createApp } from '../src/http/app.ts';
import { main } from '../src/main.ts';
import { type Route, route } from '../src/module.ts';
import { telemetryVocabulary } from '../src/telemetry-vocabulary.ts';

/** The environment of a server under test; every value is synthetic (docs/architecture/ENVIRONMENTS.md section 1). */
export const testEnvironment = {
  APP_ENV: 'ci',
  PAYMENT_PROVIDER_MODE: 'mock',
  SMS_PROVIDER_MODE: 'mock',
  FISCAL_PROVIDER_MODE: 'stub',
  DEBUG_ENDPOINTS_ENABLED: 'false',
  HTTP_HOST: '127.0.0.1',
  HTTP_PORT: '3000',
  RELEASE_ID: '2026.12.29.1+3461430',
};

type Line = Record<string, unknown> & { event: string };

/** Telemetry that keeps its log lines, so that a test can read them. */
export function recordedTelemetry() {
  const written: string[] = [];
  const telemetry = startTelemetry({
    service: 'server',
    env: 'ci',
    releaseId: testEnvironment.RELEASE_ID,
    // the stores of the health tests, which the server does not have yet (docs/architecture/ARCHITECTURE.md)
    vocabulary: [...telemetryVocabulary, 'cache', 'database'],
    destination: { write: (line) => void written.push(line) },
  });
  return { telemetry, text: () => written.join(''), lines: () => written.map((line) => JSON.parse(line) as Line) };
}

/** The operation as if it were internal and took no key: the server cannot check sign-in or keys yet (T0-034, T0-032). */
export const withoutChecks = <O extends Operation>(operation: O): O => ({
  ...operation,
  auth: { kind: 'internal' },
  idempotencyKey: false,
});

/** The HTTP app with these routes, in this process and without a listener. */
export function appWith(...routes: Route[]) {
  const recorded = recordedTelemetry();
  return { ...recorded, app: createApp(recorded.telemetry, [{ facade: {}, routes }]) };
}

export async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  await new Promise((resolve) => server.close(resolve));
  if (address === null || typeof address === 'string') throw new Error('no port was given');
  return address.port;
}

export const isWindows = process.platform === 'win32';
/** How a test title says that Windows, which cannot deliver SIGTERM to a handler, emits it inside the process. */
export const signalNote = isWindows ? ' (SIGTERM emitted inside the process on Windows)' : '';
const emitOnMessage = `process.on('message', (signal) => { process.channel?.unref(); process.emit(signal); });`;
const windowsOptions = ['--import', `data:text/javascript,${encodeURIComponent(emitOnMessage)}`];

/** Starts an entrypoint, or a file of this folder, as a process of its own. */
export function startProcess(file: string, env: Record<string, string>) {
  const child = spawn(
    process.execPath,
    [...(isWindows ? windowsOptions : []), fileURLToPath(new URL(file, import.meta.url))],
    {
      env: { PATH: process.env.PATH ?? '', SYSTEMROOT: process.env.SYSTEMROOT ?? '', ...testEnvironment, ...env },
      stdio: ['ignore', 'pipe', 'pipe', ...(isWindows ? (['ipc'] as const) : [])],
    },
  );
  let output = '';
  child.stdout?.on('data', (data) => (output += data));
  child.stderr?.on('data', (data) => (output += data));
  const exited = new Promise<number | null>((resolve) => child.once('close', resolve));
  const says = async (text: string) => {
    for (const end = Date.now() + 10_000; !output.includes(text); await sleep(10))
      if (Date.now() > end || child.exitCode !== null) throw new Error(`"${text}" was not printed in:\n${output}`);
  };
  const signal = (name: 'SIGTERM' | 'SIGINT') => (isWindows ? child.send(name) : child.kill(name));
  return { exited, says, signal, output: () => output, kill: () => child.kill('SIGKILL') };
}

const print = (text: string) => void process.stdout.write(`${text}\n`);
const after = (ms: number) => (ms < 0 ? new Promise<never>(() => undefined) : sleep(ms));

/** Three resources that print when they open and close; the last takes `OPEN_MS` to open and `CLOSE_MS` to close, or never closes when negative. */
export const printingResources = (closeMs: number): Parts['resources'] =>
  ['first', 'second', 'third'].map((name) => async () => {
    if (name === 'third') await after(Number(process.env.OPEN_MS ?? 0));
    print(`open ${name}`);
    return {
      name,
      required: true,
      check: async () => undefined,
      close: async () => {
        if (name === 'third') await after(closeMs);
        if (process.env.FAIL_CLOSE === name) throw new Error('planted close failure');
        print(`close ${name}`);
      },
    };
  });

if (import.meta.main) {
  const slow = route(withoutChecks(operations.getMe), async () => {
    print('request started');
    if (process.env.CRASH === 'throw')
      setImmediate(() => {
        throw new Error('planted crash');
      });
    if (process.env.CRASH === 'reject') void Promise.reject(new Error('planted crash'));
    await after(Number(process.env.ANSWER_MS));
    print('request answered');
    throw new Error('the answer itself does not matter');
  });
  await main(
    process.env,
    {
      resources: printingResources(Number(process.env.CLOSE_MS)),
      modules: (deps) => [...shippedParts.modules(deps), { facade: {}, routes: [slow] }],
    },
    Number(process.env.TIMEOUT_MS) || undefined,
  );
}
