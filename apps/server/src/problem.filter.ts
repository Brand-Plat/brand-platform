// Arm A's one global error handler: every error becomes application/problem+json with the request's traceId. Nest's
// own HTTP exceptions other than an unreadable body (unknown routes) keep Nest's default body, as arm B keeps
// Fastify's default 404.
import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { PROBLEM_CONTENT_TYPE, problemFor, problemFromIssues } from '@repo/s001-sample';
import { ZodSerializationException, ZodValidationException } from 'nestjs-zod';
import { ZodError } from 'zod';
import type { TracedRequest } from './trace-id.js';

interface Reply {
  code(status: number): Reply;
  type(contentType: string): Reply;
  send(body: unknown): Reply;
}

const UNREADABLE_BODY_STATUSES = new Set([400, 413, 415]);

// nestjs-zod types getZodError() as unknown because it supports Zod 3 and 4; the shared schemas are Zod 4
const issuesOf = (error: unknown) => (error instanceof ZodError ? error.issues : []);

@Catch()
export class ProblemFilter implements ExceptionFilter {
  readonly #log = new Logger('ProblemFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const { traceId } = http.getRequest<TracedRequest>();
    const reply = http.getResponse<Reply>();
    if (exception instanceof HttpException && !(exception instanceof ZodValidationException)) {
      const status = exception.getStatus();
      if (!UNREADABLE_BODY_STATUSES.has(status) && !(exception instanceof ZodSerializationException)) {
        reply.code(status).send(exception.getResponse());
        return;
      }
    }
    const body =
      exception instanceof ZodValidationException
        ? problemFromIssues(issuesOf(exception.getZodError()), traceId)
        : problemFor(exception instanceof HttpException ? { statusCode: exception.getStatus() } : exception, traceId);
    if (exception instanceof ZodSerializationException) body.status = 500;
    if (body.status >= 500) this.#log.error(`request failed traceId=${traceId}`, (exception as Error).stack);
    reply.code(body.status).type(PROBLEM_CONTENT_TYPE).send(body);
  }
}
