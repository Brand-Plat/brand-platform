import { type ProblemCode, problems } from '@repo/errors';
import { z } from 'zod';
import { named } from './fields.ts';

const code = z.enum(Object.keys(problems) as [ProblemCode, ...ProblemCode[]]);

/** The `application/problem+json` body of every refusal, as `problem` in packages/errors builds it (ADR-0014). */
export const problemBody = named(
  'Problem',
  z.object({
    type: z.string(),
    title: z.string(),
    status: z.int(),
    code,
    traceId: z.string(),
    detail: z.string().optional(),
    errors: z.array(z.object({ field: z.string(), code, detail: z.string() })).optional(),
  }),
);
