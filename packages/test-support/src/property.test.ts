import fc from 'fast-check';
import { expect, test } from 'vitest';
import { defaultNumRuns, propertySettings } from './property.ts';

const DEFAULT = 100;
const noSeed = (): number => {
  throw new Error('a seed was generated where none is needed');
};

test('propertySettings: pull requests use the fast-check default number of runs', () => {
  expect(propertySettings({}, DEFAULT, noSeed)).toEqual({ parameters: {}, note: undefined });
  // an unknown profile is not the nightly one, and a seed on a pull request is still passed on for replay
  expect(propertySettings({ FC_PROFILE: 'pr', FC_SEED: '7' }, DEFAULT, noSeed)).toEqual({
    parameters: { seed: 7 },
    note: undefined,
  });
});

test('propertySettings: nightly runs ten times as many with the given seed', () => {
  const settings = propertySettings({ FC_PROFILE: 'nightly', FC_SEED: '-42' }, DEFAULT, noSeed);
  expect(settings.parameters).toEqual({ numRuns: 1000, seed: -42 });
  expect(settings.note).toBe('fast-check: nightly profile, 1000 runs, seed -42 (replay with FC_SEED=-42)');
});

test('propertySettings: nightly without a seed generates one and prints it', () => {
  const settings = propertySettings({ FC_PROFILE: 'nightly' }, DEFAULT, () => 1234);
  expect(settings.parameters).toEqual({ numRuns: 1000, seed: 1234 });
  expect(settings.note).toContain('seed 1234');
});

test.each(['abc', '1.5', '4294967296', ''])(
  'propertySettings: the seed %j is not a 32-bit integer and is refused',
  (seed) => {
    expect(() => propertySettings({ FC_PROFILE: 'nightly', FC_SEED: seed }, DEFAULT, noSeed)).toThrow(/FC_SEED/);
  },
);

test('defaultNumRuns: reads the number of runs fast-check makes when nothing is configured', () => {
  expect(defaultNumRuns()).toBe(DEFAULT);
});

test('G-030: a run count already set globally is not taken for the default, and is kept', () => {
  const applied = fc.readConfigureGlobal();
  fc.configureGlobal({ ...applied, numRuns: 1000 });
  try {
    expect(defaultNumRuns()).toBe(DEFAULT);
    expect(fc.readConfigureGlobal().numRuns).toBe(1000);
  } finally {
    fc.resetConfigureGlobal();
    fc.configureGlobal(applied);
  }
});
