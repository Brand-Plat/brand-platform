// Arm B's one global error handler: every error becomes application/problem+json with the request's traceId.
import { PROBLEM_CONTENT_TYPE, problemFor, problemFromIssues, type ZodLikeIssue } from '@repo/s001-sample';
import type { FastifyInstance } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';

// fastify-type-provider-zod joins an issue's path into instancePath (`/lines/0/quantity`); numeric segments are indexes
function issuesFrom(validation: { instancePath: string; keyword: string; message?: string }[]): ZodLikeIssue[] {
  return validation.map((v) => ({
    path: v.instancePath
      .split('/')
      .filter(Boolean)
      .map((segment) => (/^\d+$/.test(segment) ? Number(segment) : segment)),
    code: v.keyword,
    message: v.message ?? 'Invalid value',
  }));
}

export function registerProblemHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    const body = hasZodFastifySchemaValidationErrors(error)
      ? problemFromIssues(issuesFrom(error.validation), request.traceId)
      : problemFor(error, request.traceId);
    if (body.status >= 500) request.log.error({ err: error, traceId: request.traceId }, 'request failed');
    return reply.code(body.status).type(PROBLEM_CONTENT_TYPE).send(body);
  });
}
