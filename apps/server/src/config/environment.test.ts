import { spawnSync } from 'node:child_process';
import { inspect } from 'node:util';
import { describe, expect, it, vi } from 'vitest';
import { ConfigError, loadConfig } from './environment.ts';
import { environmentSchema } from './environment-schema.ts';

type Environment = Record<string, string | undefined>;

// these tests start processes, which takes more than the default 5 seconds on a busy machine (T0-172)
vi.setConfig({ testTimeout: 20_000 });

const VARIABLES = [
  'APP_ENV',
  'PAYMENT_PROVIDER_MODE',
  'SMS_PROVIDER_MODE',
  'FISCAL_PROVIDER_MODE',
  'DEBUG_ENDPOINTS_ENABLED',
  'HTTP_HOST',
  'HTTP_PORT',
  'RELEASE_ID',
];

const listening = { HTTP_HOST: '127.0.0.1', HTTP_PORT: '3000', RELEASE_ID: '2026.12.29.1+3461430' };

const localEnvironment = (changes: Environment = {}): Environment => ({
  APP_ENV: 'local',
  PAYMENT_PROVIDER_MODE: 'mock',
  SMS_PROVIDER_MODE: 'mock',
  FISCAL_PROVIDER_MODE: 'stub',
  DEBUG_ENDPOINTS_ENABLED: 'true',
  ...listening,
  ...changes,
});

const stagingEnvironment = (changes: Environment = {}): Environment => ({
  APP_ENV: 'staging',
  PAYMENT_PROVIDER_MODE: 'sandbox',
  SMS_PROVIDER_MODE: 'sandbox',
  FISCAL_PROVIDER_MODE: 'sandbox',
  DEBUG_ENDPOINTS_ENABLED: 'false',
  ...listening,
  ...changes,
});

const productionEnvironment = (changes: Environment = {}): Environment => ({
  APP_ENV: 'production',
  PAYMENT_PROVIDER_MODE: 'live',
  SMS_PROVIDER_MODE: 'live',
  FISCAL_PROVIDER_MODE: 'live',
  DEBUG_ENDPOINTS_ENABLED: 'false',
  ...listening,
  ...changes,
});

const withKeyRemoved = (name: string, env: Environment): Environment =>
  Object.fromEntries(Object.entries(env).filter(([key]) => key !== name));

function bootError(env: Environment): ConfigError {
  try {
    loadConfig(env);
  } catch (error) {
    if (error instanceof ConfigError) return error;
    throw error;
  }
  throw new Error('the configuration loaded, but it should have been refused');
}

const namedIn = (text: string): string[] => VARIABLES.filter((name) => text.includes(name));

function boot(env: Environment) {
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !VARIABLES.includes(name)));
  const moduleUrl = new URL('./environment.ts', import.meta.url).href;
  const script = `const config = await import(${JSON.stringify(moduleUrl)}); config.loadConfig(process.env);`;
  return spawnSync(process.execPath, ['--input-type=module', '--eval', script], {
    encoding: 'utf8',
    env: { ...inherited, ...env },
  });
}

it('a valid environment becomes the typed configuration', () => {
  const config = loadConfig(stagingEnvironment({ APP_ENV: 'ci', SMS_PROVIDER_MODE: 'mock', UNRELATED: 'ignored' }));

  expect(config).toEqual({
    appEnv: 'ci',
    providerModes: { payment: 'sandbox', sms: 'mock', fiscal: 'sandbox' },
    debugEndpointsEnabled: false,
    http: { host: '127.0.0.1', port: 3000 },
    releaseId: '2026.12.29.1+3461430',
  });
});

it.each([
  ['HTTP_HOST', '0.0.0.0'],
  ['HTTP_PORT', '1'],
  ['HTTP_PORT', '65535'],
  ['RELEASE_ID', '2026.12.29.12+34614305e2a9bc05307e28bce7ca8e5aa6a9d74e'],
  ['RELEASE_ID', '2028.02.29.1+3461430'],
])('%s=%s is accepted', (name, value) => {
  const { http, releaseId } = loadConfig(localEnvironment({ [name]: value }));

  expect([http.host, String(http.port), releaseId]).toContain(value);
});

describe('boot fails when a variable is missing', () => {
  it('every variable in the schema is among these cases', () => {
    expect(Object.keys(environmentSchema.shape).sort()).toEqual([...VARIABLES].sort());
  });

  it.each(VARIABLES)('%s absent', (name) => {
    const { message } = bootError(withKeyRemoved(name, localEnvironment()));

    expect(message).toContain(`${name} is missing`);
    expect(namedIn(message)).toEqual([name]);
  });

  it.each(VARIABLES)('%s empty', (name) => {
    const { message } = bootError(localEnvironment({ [name]: '' }));

    expect(message).toContain(`${name} is missing`);
  });

  it('a real process exits non-zero and names the variable', () => {
    const result = boot(localEnvironment({ SMS_PROVIDER_MODE: undefined }));

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('SMS_PROVIDER_MODE is missing');
  });

  it('a real process with every variable valid exits 0', () => {
    const result = boot(localEnvironment());

    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  });
});

describe('boot fails when a value is invalid', () => {
  it('no environment or provider mode is valid beyond the documented ones', () => {
    const { APP_ENV, PAYMENT_PROVIDER_MODE, SMS_PROVIDER_MODE, FISCAL_PROVIDER_MODE } = environmentSchema.shape;

    expect(new Set(APP_ENV.options)).toEqual(new Set(['local', 'ci', 'preview', 'staging', 'production']));
    expect(new Set(PAYMENT_PROVIDER_MODE.options)).toEqual(new Set(['mock', 'sandbox', 'live']));
    expect(new Set(SMS_PROVIDER_MODE.options)).toEqual(new Set(['mock', 'sandbox', 'live']));
    expect(new Set(FISCAL_PROVIDER_MODE.options)).toEqual(new Set(['stub', 'sandbox', 'live']));
  });

  it.each([
    ['APP_ENV', 'development'],
    ['APP_ENV', 'Local'],
    ['APP_ENV', 'prod'],
    ['PAYMENT_PROVIDER_MODE', 'stub'],
    ['PAYMENT_PROVIDER_MODE', 'MOCK'],
    ['SMS_PROVIDER_MODE', 'stub'],
    ['SMS_PROVIDER_MODE', 'MOCK'],
    ['FISCAL_PROVIDER_MODE', 'mock'],
    ['FISCAL_PROVIDER_MODE', 'STUB'],
    ['DEBUG_ENDPOINTS_ENABLED', 'yes'],
    ['DEBUG_ENDPOINTS_ENABLED', 'on'],
    ['DEBUG_ENDPOINTS_ENABLED', '1'],
    ['DEBUG_ENDPOINTS_ENABLED', 'TRUE'],
    ['DEBUG_ENDPOINTS_ENABLED', 'off'],
    ['DEBUG_ENDPOINTS_ENABLED', '0'],
    ['DEBUG_ENDPOINTS_ENABLED', 'FALSE'],
    ['HTTP_HOST', 'localhost'],
    ['HTTP_HOST', '10.0.0.4'],
    ['HTTP_PORT', '0'],
    ['HTTP_PORT', '65536'],
    ['HTTP_PORT', '080'],
    ['HTTP_PORT', '3e3'],
    ['HTTP_PORT', '-1'],
    ['HTTP_PORT', '80.5'],
    ['RELEASE_ID', 'dev'],
    ['RELEASE_ID', '2026.12.29+3461430'],
    ['RELEASE_ID', '2026.12.29.1'],
    ['RELEASE_ID', '2026.12.29.1+346143'],
  ])('%s=%s', (name, value) => {
    const { message } = bootError(localEnvironment({ [name]: value }));

    expect(message).toContain(`${name} is invalid`);
    expect(namedIn(message)).toEqual([name]);
  });

  it('a real process exits non-zero and names the variable', () => {
    const result = boot(localEnvironment({ APP_ENV: 'development' }));

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('APP_ENV is invalid');
  });
});

it.each([
  '2026.02.29.1+3461430',
  '2026.00.10.1+3461430',
  '2026.13.10.1+3461430',
  '2026.04.31.1+3461430',
  '2026.12.00.1+3461430',
])('RELEASE_ID=%s is refused, because there is no such day', (value) => {
  const { message } = bootError(localEnvironment({ RELEASE_ID: value }));

  expect(message).toContain('RELEASE_ID is invalid');
});

it.each(['dev', '', '2026.02.29.1+3461430'])('RELEASE_ID=%s is reported once', (value) => {
  const { message } = bootError(localEnvironment({ RELEASE_ID: value }));

  expect(message.match(/RELEASE_ID/g)).toHaveLength(1);
});

describe.each(VARIABLES)('%s with unusual text', (name) => {
  it.each([
    ['a very long value', 'x'.repeat(100_000)],
    ['a valid value with a line break after it', `${localEnvironment()[name]}\n`],
    ['a valid value with a space before it', ` ${localEnvironment()[name]}`],
    ['Ethiopic text', 'አካባቢ'],
    ['a Cyrillic letter among Latin ones', 'lосal'],
  ])('%s is refused and not printed', (_, value) => {
    const error = bootError(localEnvironment({ [name]: value }));

    expect(error.message).toContain(`${name} is invalid`);
    expect(namedIn(error.message)).toEqual([name]);
    expect(inspect(error, { depth: null, showHidden: true })).not.toContain(value);
  });
});

const planted = 'planted-value-7f3a';
const badEnvironment = () =>
  localEnvironment({
    APP_ENV: planted,
    PAYMENT_PROVIDER_MODE: undefined,
    SMS_PROVIDER_MODE: planted,
    DEBUG_ENDPOINTS_ENABLED: planted,
  });

describe('a failed boot names every bad variable and never prints a value', () => {
  it('in the error', () => {
    const error = bootError(badEnvironment());

    expect(namedIn(error.message)).toEqual([
      'APP_ENV',
      'PAYMENT_PROVIDER_MODE',
      'SMS_PROVIDER_MODE',
      'DEBUG_ENDPOINTS_ENABLED',
    ]);
    expect(inspect(error, { depth: null, showHidden: true })).not.toContain(planted);
  });

  it('in the output of a real process', () => {
    const { stdout, stderr } = boot(badEnvironment());

    expect(namedIn(stderr)).toEqual([
      'APP_ENV',
      'PAYMENT_PROVIDER_MODE',
      'SMS_PROVIDER_MODE',
      'DEBUG_ENDPOINTS_ENABLED',
    ]);
    expect(stdout + stderr).not.toContain(planted);
  });

  it('when a guard refuses the values', () => {
    const { message } = bootError(
      stagingEnvironment({ PAYMENT_PROVIDER_MODE: 'mock', SMS_PROVIDER_MODE: 'live', FISCAL_PROVIDER_MODE: 'live' }),
    );

    expect(namedIn(message)).toEqual(['PAYMENT_PROVIDER_MODE', 'SMS_PROVIDER_MODE', 'FISCAL_PROVIDER_MODE']);
    expect(message).not.toMatch(/\b(?:mock|live)\b/);
  });

  it('when production refuses every provider mode and debug endpoints together', () => {
    const { message } = bootError(
      productionEnvironment({
        PAYMENT_PROVIDER_MODE: 'mock',
        SMS_PROVIDER_MODE: 'sandbox',
        FISCAL_PROVIDER_MODE: 'stub',
        DEBUG_ENDPOINTS_ENABLED: 'true',
      }),
    );

    expect(namedIn(message)).toEqual([
      'PAYMENT_PROVIDER_MODE',
      'SMS_PROVIDER_MODE',
      'FISCAL_PROVIDER_MODE',
      'DEBUG_ENDPOINTS_ENABLED',
    ]);
    expect(message).not.toMatch(/\b(?:mock|sandbox|stub|true)\b/);
  });
});

it('a guard refusal never prints the refused value or the rest of the environment', () => {
  const error = bootError(productionEnvironment({ SMS_PROVIDER_MODE: 'mock', UNRELATED: planted }));
  const printed = inspect(error, { depth: null, showHidden: true });

  expect(printed).not.toContain("'mock'");
  expect(printed).not.toContain(planted);
});

describe('TM-023 production requires every provider mode to be live', () => {
  it('boots when all three are live', () => {
    const config = loadConfig(productionEnvironment());

    expect(config.providerModes).toEqual({ payment: 'live', sms: 'live', fiscal: 'live' });
  });

  it.each([
    ['PAYMENT_PROVIDER_MODE', 'mock'],
    ['PAYMENT_PROVIDER_MODE', 'sandbox'],
    ['SMS_PROVIDER_MODE', 'mock'],
    ['SMS_PROVIDER_MODE', 'sandbox'],
    ['FISCAL_PROVIDER_MODE', 'stub'],
    ['FISCAL_PROVIDER_MODE', 'sandbox'],
  ])('refuses %s=%s', (name, value) => {
    const { message } = bootError(productionEnvironment({ [name]: value }));

    expect(namedIn(message)).toEqual([name]);
  });
});

describe('TM-023 no other environment accepts a live provider mode', () => {
  it.each([
    ['local', 'PAYMENT_PROVIDER_MODE'],
    ['local', 'SMS_PROVIDER_MODE'],
    ['local', 'FISCAL_PROVIDER_MODE'],
    ['ci', 'PAYMENT_PROVIDER_MODE'],
    ['ci', 'SMS_PROVIDER_MODE'],
    ['ci', 'FISCAL_PROVIDER_MODE'],
    ['preview', 'PAYMENT_PROVIDER_MODE'],
    ['preview', 'SMS_PROVIDER_MODE'],
    ['preview', 'FISCAL_PROVIDER_MODE'],
    ['staging', 'PAYMENT_PROVIDER_MODE'],
    ['staging', 'SMS_PROVIDER_MODE'],
    ['staging', 'FISCAL_PROVIDER_MODE'],
  ])('%s refuses a live %s', (appEnv, name) => {
    const { message } = bootError(stagingEnvironment({ APP_ENV: appEnv, [name]: 'live' }));

    expect(namedIn(message)).toEqual([name]);
  });
});

describe('TM-023 mock provider modes are refused outside local, ci and preview', () => {
  it.each(['local', 'ci', 'preview'])('%s accepts mock payment and SMS and the fiscal stub', (appEnv) => {
    const config = loadConfig(localEnvironment({ APP_ENV: appEnv }));

    expect(config.providerModes).toEqual({ payment: 'mock', sms: 'mock', fiscal: 'stub' });
  });

  it.each(['PAYMENT_PROVIDER_MODE', 'SMS_PROVIDER_MODE'])('staging refuses a mock %s', (name) => {
    const { message } = bootError(stagingEnvironment({ [name]: 'mock' }));

    expect(namedIn(message)).toEqual([name]);
  });

  it('staging accepts the fiscal stub', () => {
    const config = loadConfig(stagingEnvironment({ FISCAL_PROVIDER_MODE: 'stub' }));

    expect(config.providerModes.fiscal).toBe('stub');
  });
});

describe('TM-023 production refuses debug endpoints', () => {
  it('refuses to boot with them on', () => {
    const { message } = bootError(productionEnvironment({ DEBUG_ENDPOINTS_ENABLED: 'true' }));

    expect(namedIn(message)).toEqual(['DEBUG_ENDPOINTS_ENABLED']);
  });

  it.each([
    ['local', 'true', true],
    ['local', 'false', false],
    ['ci', 'true', true],
    ['ci', 'false', false],
    ['preview', 'true', true],
    ['preview', 'false', false],
    ['staging', 'true', true],
    ['staging', 'false', false],
  ])('%s accepts %s', (appEnv, value, expected) => {
    const config = loadConfig(stagingEnvironment({ APP_ENV: appEnv, DEBUG_ENDPOINTS_ENABLED: value }));

    expect(config.debugEndpointsEnabled).toBe(expected);
  });
});
