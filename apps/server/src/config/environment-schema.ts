import { z } from 'zod';

const isCalendarDay = (day: string) => z.iso.date().safeParse(day).success;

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
  HTTP_HOST: z.enum(['127.0.0.1', '0.0.0.0']),
  HTTP_PORT: z
    .string()
    .regex(/^[1-9]\d{0,4}$/)
    .transform(Number)
    .pipe(z.int().max(65_535)),
  RELEASE_ID: z
    .string()
    // without `abort`, a malformed id is also checked as a day and reported twice (https://zod.dev/api#abort)
    .regex(/^\d{4}\.\d{2}\.\d{2}\.\d{1,4}\+[0-9a-f]{7,40}$/, { abort: true })
    .refine((id) => isCalendarDay(id.slice(0, 10).replaceAll('.', '-'))),
});
