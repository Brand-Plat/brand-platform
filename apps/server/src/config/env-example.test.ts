import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { expect, it } from 'vitest';
import { loadConfig } from './environment.ts';
import { environmentSchema } from './environment-schema.ts';

const example = () => readFileSync(new URL('../../../../.env.example', import.meta.url), 'utf8');

function differences(text: string) {
  const inExample = Object.keys(parseEnv(text));
  const inSchema = Object.keys(environmentSchema.shape);
  return {
    onlyInExample: inExample.filter((name) => !inSchema.includes(name)),
    onlyInSchema: inSchema.filter((name) => !inExample.includes(name)),
  };
}

const SET_IN = /^# Set in: (?:local|ci|preview|staging|production)(?:, (?:local|ci|preview|staging|production))*\./;

function withoutEnvironments(text: string): string[] {
  const lines = text.split(/\r?\n/);
  return Object.keys(parseEnv(text)).filter((name) => {
    const above = lines[lines.findIndex((line) => line.startsWith(`${name}=`)) - 1] ?? '';
    return !SET_IN.test(above);
  });
}

it('the example file and the schema declare the same variables', () => {
  expect(differences(example())).toEqual({ onlyInExample: [], onlyInSchema: [] });
});

it('a variable in only one of them is reported', () => {
  const renamed = example().replace(/^APP_ENV=/m, 'APP_ENVIRONMENT=');

  expect(differences(renamed)).toEqual({ onlyInExample: ['APP_ENVIRONMENT'], onlyInSchema: ['APP_ENV'] });
});

it('every example variable says which environments set it', () => {
  expect(withoutEnvironments(example())).toEqual([]);
});

it('an example variable that does not say so is reported', () => {
  expect(withoutEnvironments(`${example()}\nUNDOCUMENTED=x\n`)).toEqual(['UNDOCUMENTED']);
});

it('the example file boots as local', () => {
  const config = loadConfig(parseEnv(example()));

  expect(config.appEnv).toBe('local');
  expect(config.providerModes).toEqual({ payment: 'mock', sms: 'mock', fiscal: 'stub' });
});
