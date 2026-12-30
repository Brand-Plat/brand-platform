import type { Telemetry } from '@repo/telemetry';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

declare module 'fastify' {
  interface FastifyContextConfig {
    /** Such as `/api/orders/{orderId}`, as telemetry's vocabulary has it (docs/architecture/OBSERVABILITY.md). */
    template?: string;
  }
}

const failures = new WeakMap<FastifyRequest, unknown>();

/** Marks the request's span as failed, once it ends. */
export function recordFailure(request: FastifyRequest, failure: unknown): void {
  failures.set(request, failure);
}

/** The trace id the answer carries in its header, for the problem in its body (docs/api/API_GUIDELINES.md). */
export const traceIdOf = (reply: FastifyReply): string => String(reply.getHeader('trace-id'));

const closed = (reply: FastifyReply) => new Promise<void>((resolve) => reply.raw.once('close', resolve));

/**
 * Starts the request's span, sets the `Trace-Id` header, and calls `next` inside the span, which ends with the answer.
 * It starts a new trace: an id the client sends is ignored (docs/api/API_GUIDELINES.md).
 */
export function openRequest(
  telemetry: Telemetry,
  request: FastifyRequest,
  reply: FastifyReply,
  next: () => void,
): void {
  const started = performance.now();
  const { template } = request.routeOptions.config;
  const attributes = { 'http.request.method': request.method, ...(template && { 'http.route': template }) };
  const name = template ? `${request.method} ${template}` : 'http.request.unmatched';

  const serve = async () => {
    reply.header('trace-id', telemetry.traceparent()?.split('-')[1]);
    const ended = closed(reply);
    next();
    await ended;
    telemetry.logger('http').info({
      event: 'http.request.completed',
      'http.route': template,
      'http.request.method': request.method,
      'http.response.status_code': reply.statusCode,
      durationMs: Math.round(performance.now() - started),
      aborted: !reply.raw.writableFinished,
    });
    if (failures.has(request)) throw failures.get(request);
  };
  telemetry
    .span(name, { kind: 'server', requestId: request.id, parent: null, attributes }, serve)
    .catch(() => undefined);
}

/** Gives every request its span, ids and completion line (docs/architecture/OBSERVABILITY.md, Logging rules). */
export function traceRequests(app: FastifyInstance, telemetry: Telemetry): void {
  app.addHook('onRequest', (request, reply, done) => openRequest(telemetry, request, reply, done));
}
