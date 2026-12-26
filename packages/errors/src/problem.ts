import { type ProblemCode, problems } from './generated/catalogue.ts';

// <brand> is a placeholder until the brand is chosen (docs/PLACEHOLDERS.md).
const TYPE_PREFIX = 'urn:<brand>:problem:';

/** What is wrong with one field; `field` is its path, such as `lines[0].quantity` (docs/api/API_GUIDELINES.md). */
interface FieldError {
  readonly field: string;
  readonly code: ProblemCode;
  readonly detail: string;
}

/**
 * What differs between two occurrences of the same problem. `detail` helps the reader and never carries personal data,
 * echoed input or internals (R-SEC-011); clients branch on the code.
 */
interface Occurrence {
  readonly traceId: string;
  readonly detail?: string;
  readonly errors?: readonly FieldError[];
}

/** The body of an `application/problem+json` response (RFC 9457; docs/api/API_GUIDELINES.md). */
interface Problem extends Occurrence {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly code: ProblemCode;
}

/**
 * Builds the body for one occurrence. The type, title and status depend only on the code (ADR-0014). Anything else on
 * the occurrence or its field errors, such as a rejected value, is left out (R-SEC-011).
 */
export function problem(code: ProblemCode, { traceId, detail, errors }: Occurrence): Problem {
  const words = code.toLowerCase().split('_');
  const sentence = words.join(' ');
  return {
    type: `${TYPE_PREFIX}${words.join('-')}`,
    title: `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}`,
    status: problems[code].status,
    code,
    traceId,
    ...(detail !== undefined && { detail }),
    ...(errors !== undefined && {
      errors: errors.map((error) => ({ field: error.field, code: error.code, detail: error.detail })),
    }),
  };
}
