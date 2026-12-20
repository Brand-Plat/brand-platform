// The trace-id hook (founder decision Q2, 2026-12-20): the shared traceIdFrom on every request, then the Trace-Id header.
import { traceIdFrom } from '@repo/s001-sample';
import type { FastifyInstance } from 'fastify';

declare module 'fastify' {
  interface FastifyRequest {
    traceId: string;
  }
}

export function registerTraceId(app: FastifyInstance, generate: () => string): void {
  app.decorateRequest('traceId', '');
  app.addHook('onRequest', async (request, reply) => {
    const header = request.headers.traceparent;
    request.traceId = traceIdFrom(typeof header === 'string' ? header : undefined, generate);
    reply.header('Trace-Id', request.traceId);
  });
}
