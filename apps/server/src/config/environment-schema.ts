import { z } from 'zod';

/**
 * Every variable the server reads at boot; `.env.example` lists the same ones. Internal to this folder: it checks each
 * variable alone, and only `loadConfig` applies the guard rules (docs/architecture/ENVIRONMENTS.md section 2).
 */
export const environmentSchema = z.object({
  APP_ENV: z.enum(['local', 'ci', 'preview', 'staging', 'production']),
  PAYMENT_PROVIDER_MODE: z.enum(['mock', 'sandbox', 'live']),
  SMS_PROVIDER_MODE: z.enum(['mock', 'sandbox', 'live']),
  FISCAL_PROVIDER_MODE: z.enum(['stub', 'sandbox', 'live']),
  DEBUG_ENDPOINTS_ENABLED: z.stringbool({ truthy: ['true'], falsy: ['false'], case: 'sensitive' }),
});
