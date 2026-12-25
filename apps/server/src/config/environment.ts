import { z } from 'zod';

/** Every variable the server reads at boot; `.env.example` lists the same ones. Its rules: docs/architecture/ENVIRONMENTS.md section 2. */
export const environmentSchema = z.object({
  APP_ENV: z.enum(['local', 'ci', 'preview', 'staging', 'production']),
  PAYMENT_PROVIDER_MODE: z.enum(['mock', 'sandbox', 'live']),
  SMS_PROVIDER_MODE: z.enum(['mock', 'sandbox', 'live']),
  FISCAL_PROVIDER_MODE: z.enum(['stub', 'sandbox', 'live']),
  DEBUG_ENDPOINTS_ENABLED: z.stringbool({ truthy: ['true'], falsy: ['false'], case: 'sensitive' }),
});

type Environment = z.infer<typeof environmentSchema>;

/** The server's boot configuration, valid for its environment. */
export interface Config {
  readonly appEnv: Environment['APP_ENV'];
  readonly providerModes: {
    readonly payment: Environment['PAYMENT_PROVIDER_MODE'];
    readonly sms: Environment['SMS_PROVIDER_MODE'];
    readonly fiscal: Environment['FISCAL_PROVIDER_MODE'];
  };
  readonly debugEndpointsEnabled: boolean;
}

/** The environment cannot be used. The message names each variable at fault and never repeats a value it was given. */
export class ConfigError extends Error {
  override readonly name = 'ConfigError';

  constructor(problems: readonly string[]) {
    super(`the environment is not valid:\n${problems.map((problem) => `- ${problem}`).join('\n')}`);
  }
}

const ALLOWS_MOCKS: readonly Environment['APP_ENV'][] = ['local', 'ci', 'preview'];

function modeProblem(appEnv: Environment['APP_ENV'], mode: string): string | undefined {
  if (appEnv === 'production') return mode === 'live' ? undefined : 'must be live in production';
  if (mode === 'live') return 'uses a mode reserved for production';
  if (mode === 'mock' && !ALLOWS_MOCKS.includes(appEnv)) return `uses a mode reserved for ${ALLOWS_MOCKS.join(', ')}`;
  return undefined;
}

function guardProblems(environment: Environment): string[] {
  const { APP_ENV: appEnv, DEBUG_ENDPOINTS_ENABLED: debugEndpointsEnabled } = environment;
  const modes = ['PAYMENT_PROVIDER_MODE', 'SMS_PROVIDER_MODE', 'FISCAL_PROVIDER_MODE'] as const;
  const problems = modes.flatMap((name) => {
    const problem = modeProblem(appEnv, environment[name]);
    return problem ? [`${name} ${problem}`] : [];
  });
  if (appEnv === 'production' && debugEndpointsEnabled)
    problems.push('DEBUG_ENDPOINTS_ENABLED must be off in production');
  return problems;
}

/**
 * Turns the process environment into the configuration. Call it once, at boot, with `process.env`; other variables are
 * ignored. Every variable is required and none has a default.
 * Throws one `ConfigError` naming every missing or invalid variable or, when each is valid alone, every one the
 * environment's guard rules refuse (docs/architecture/ENVIRONMENTS.md section 2).
 */
export function loadConfig(env: Readonly<Record<string, string | undefined>>): Config {
  const parsed = environmentSchema.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError(
      parsed.error.issues.map(({ path, message }) => {
        const name = String(path[0]);
        return env[name] ? `${name} is invalid: ${message}` : `${name} is missing`;
      }),
    );
  }
  const problems = guardProblems(parsed.data);
  if (problems.length > 0) throw new ConfigError(problems);
  return {
    appEnv: parsed.data.APP_ENV,
    providerModes: {
      payment: parsed.data.PAYMENT_PROVIDER_MODE,
      sms: parsed.data.SMS_PROVIDER_MODE,
      fiscal: parsed.data.FISCAL_PROVIDER_MODE,
    },
    debugEndpointsEnabled: parsed.data.DEBUG_ENDPOINTS_ENABLED,
  };
}
