import { randomUUID } from 'node:crypto';
import type { Telemetry } from '@repo/telemetry';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Module } from '../module.ts';
import { answerErrors, sendNotFound } from './problems.ts';
import { openRequest, traceRequests } from './request-context.ts';
import { installZodBridge, registerRoute } from './zod-bridge.ts';

/**
 * Closes each connection with the answer to its request in flight. Fastify closes only those idle when the stop begins,
 * so a client that keeps its connection would hold the process until the timeout (ADR-0054 Decision 5).
 */
function closeConnectionsWhenStopping(app: FastifyInstance): void {
  let stopping = false;
  app.addHook('preClose', async () => {
    stopping = true;
  });
  app.addHook('onSend', async (_request, reply) => {
    if (stopping) reply.header('connection', 'close');
  });
}

/**
 * The HTTP app with every module's routes under `/api`, not yet listening. Each module is an encapsulated plugin.
 * Fastify's own logger stays off, because it logs addresses, which can hold what a customer typed (R-SEC-010).
 */
export function createApp(telemetry: Telemetry, modules: readonly Module[]): FastifyInstance {
  const app = Fastify({
    genReqId: () => randomUUID(),
    exposeHeadRoutes: false,
    // an address the router cannot read reaches no hook and no handler
    // (https://fastify.dev/docs/latest/Reference/Server/#frameworkerrors)
    frameworkErrors: (_error, request, reply) => openRequest(telemetry, request, reply, () => sendNotFound(reply)),
  });
  installZodBridge(app);
  closeConnectionsWhenStopping(app);
  traceRequests(app, telemetry);
  answerErrors(app, telemetry.logger('http'));
  for (const { routes = [] } of modules) {
    app.register(
      async (scope) => {
        for (const route of routes) registerRoute(scope, route);
      },
      { prefix: '/api' },
    );
  }
  return app;
}
