import fc from 'fast-check';

/** How many times the nightly run multiplies fast-check's default number of runs (ADR-0032 Decision 5). */
const NIGHTLY_MULTIPLIER = 10;
const PROFILE = 'FC_PROFILE';
const SEED = 'FC_SEED';
const INT32_MIN = -0x80000000;
const INT32_MAX = 0x7fffffff;

/** The fast-check settings the run uses, and the line to print so a failure can be replayed (absent when silent). */
export interface PropertySettings {
  readonly parameters: { readonly numRuns?: number; readonly seed?: number };
  readonly note: string | undefined;
}

/**
 * The number of runs fast-check makes when nothing is configured, read from fast-check itself. The global settings are
 * cleared while it is read and then restored, so a run count the setup file already applied is never mistaken for the
 * default (and never multiplied again).
 */
export function defaultNumRuns(): number {
  const applied = fc.readConfigureGlobal();
  fc.resetConfigureGlobal();
  try {
    return fc.check(fc.property(fc.constant(0), () => true)).numRuns;
  } finally {
    fc.configureGlobal(applied);
  }
}

function parseSeed(raw: string): number {
  const seed = Number(raw);
  if (raw.trim() === '' || !Number.isInteger(seed) || seed < INT32_MIN || seed > INT32_MAX) {
    throw new RangeError(`${SEED} must be a 32-bit integer, got "${raw}"`);
  }
  return seed;
}

/**
 * Run settings for the property tests. Pull requests keep fast-check's default number of runs; `FC_PROFILE=nightly`
 * runs ten times as many with a seed from `FC_SEED`, or from `newSeed` when none is given, and returns a note naming
 * it. A seed in `FC_SEED` is always used, so any run can be replayed.
 */
export function propertySettings(
  env: Readonly<Record<string, string | undefined>>,
  defaultRuns: number,
  newSeed: () => number,
): PropertySettings {
  const given = env[SEED];
  if (env[PROFILE] !== 'nightly') {
    return { parameters: given === undefined ? {} : { seed: parseSeed(given) }, note: undefined };
  }
  const seed = given === undefined ? newSeed() : parseSeed(given);
  const numRuns = defaultRuns * NIGHTLY_MULTIPLIER;
  return {
    parameters: { numRuns, seed },
    note: `fast-check: nightly profile, ${numRuns} runs, seed ${seed} (replay with ${SEED}=${seed})`,
  };
}
