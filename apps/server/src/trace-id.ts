// The trace-id hook (founder decision Q2, 2026-12-20), registered on the Fastify instance under Nest exactly as arm B
// registers it: the shared traceIdFrom on every request, then the Trace-Id header.
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { traceIdFrom } from '@repo/s001-sample';

export interface TracedRequest {
  traceId: string;
  headers: Record<string, string | string[] | undefined>;
}

export function registerTraceId(app: NestFastifyApplication, generate: () => string): void {
  const fastify = app.getHttpAdapter().getInstance();
  fastify.decorateRequest('traceId', '');
  fastify.addHook('onRequest', async (request, reply) => {
    const traced = request as unknown as TracedRequest;
    const header = traced.headers.traceparent;
    traced.traceId = traceIdFrom(typeof header === 'string' ? header : undefined, generate);
    reply.header('Trace-Id', traced.traceId);
  });
}
