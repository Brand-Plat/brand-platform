import { type ProblemCode, problem } from '@repo/errors';
import type { Logger } from '@repo/telemetry';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { ProblemError } from '../module.ts';
import { recordFailure, traceIdOf } from './request-context.ts';
import { contractIssues } from './zod-bridge.ts';

type FieldErrors = NonNullable<Parameters<typeof problem>[1]['errors']>;

/** Our own words for Zod's issue codes: Zod's message can repeat what was sent, such as an unknown field's name (R-SEC-011). */
const DETAILS: ReadonlyMap<string, string> = new Map([
  ['invalid_type', 'This has the wrong type.'],
  ['too_big', 'This is too large.'],
  ['too_small', 'This is too small.'],
  ['unrecognized_keys', 'This has a field that is not accepted here.'],
]);

/** `/lines/0/quantity` as `lines[0].quantity` (docs/api/API_GUIDELINES.md); a body or query refused whole is named so. */
const fieldOf = (instancePath: string, part: string) =>
  instancePath
    .slice(1)
    .replace(/(?:^|\/)(\d{1,4})(?=\/|$)/g, '[$1]')
    .replaceAll('/', '.') || part;

const invalid = (field: string, detail: string) => ({ field, code: 'VALIDATION_FAILED', detail }) as const;

function send(reply: FastifyReply, code: ProblemCode, errors?: FieldErrors): void {
  const body = problem(code, { traceId: traceIdOf(reply), ...(errors && { errors }) });
  // text, so that Fastify does not look for a response schema (https://fastify.dev/docs/latest/Reference/Reply/#strings)
  reply.code(body.status).type('application/problem+json; charset=utf-8').send(JSON.stringify(body));
}

/** Answers an address no route has. */
export const sendNotFound = (reply: FastifyReply): void => send(reply, 'RESOURCE_NOT_FOUND');

const read = (error: unknown, field: string): unknown =>
  typeof error === 'object' && error !== null ? Reflect.get(error, field) : undefined;

function isRefusedByFastify(error: unknown): boolean {
  const status = Number(read(error, 'statusCode'));
  return String(read(error, 'code')).startsWith('FST_ERR_') && status >= 400 && status < 500;
}

function invalidFields(error: unknown): FieldErrors | undefined {
  const issues = contractIssues(error);
  if (!issues)
    return isRefusedByFastify(error) ? [invalid('body', 'This cannot be read, or is too large.')] : undefined;
  const part = read(error, 'validationContext') === 'querystring' ? 'query' : 'body';
  return issues.map(({ keyword, instancePath }) =>
    invalid(fieldOf(instancePath, part), DETAILS.get(keyword) ?? 'This is not valid.'),
  );
}

/** Every failure becomes a problem; one nobody foresaw is logged and masked (ADR-0054 Decision 4, ADR-0014). */
export function answerErrors(app: FastifyInstance, log: Logger): void {
  app.setNotFoundHandler((_request, reply) => sendNotFound(reply));
  app.setErrorHandler((error, request, reply) => {
    if (request.is404) return sendNotFound(reply);
    if (error instanceof ProblemError) return send(reply, error.code);
    const errors = invalidFields(error);
    if (errors) return send(reply, 'VALIDATION_FAILED', errors);
    log.error({ event: 'http.request.failed', error });
    recordFailure(request, error);
    return send(reply, 'SYSTEM_INTERNAL_ERROR');
  });
}
