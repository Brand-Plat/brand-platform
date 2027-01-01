import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Socket } from 'node:net';
import type { Telemetry } from '@repo/telemetry';
import Fastify, { type FastifyInstance } from 'fastify';
import { API_PREFIX, type Module, type Route } from '../module.ts';
import { answerErrors, sendNotFound } from './problems.ts';
import { openRequest, traceRequests } from './request-context.ts';
import { describeRoutes, installZodBridge, registerRoute } from './zod-bridge.ts';

/** Enough for the largest body, 1 MiB, at 70 kbit/s; without it Fastify waits for ever (https://fastify.dev/docs/latest/Reference/Server/#requesttimeout, TM-024). */
const REQUEST_TIMEOUT_MS = 120_000;

/**
 * Once the stop begins, a connection closes as soon as it has no request in progress. One that has none when it begins
 * is idle, or its request has not fully arrived: no handler has seen that request, so no work is lost. Fastify closes
 * only the idle ones, so one slow or hostile client would hold every stop until the timeout (ADR-0054 Decision 5,
 * R-OPS-011, TM-024). A client can have several requests in progress on one connection, which are answered in order.
 */
function closeConnectionsWhenStopping(app: FastifyInstance): void {
  const inProgress = new Map<Socket, Set<IncomingMessage>>();
  let stopping = false;
  app.server.on('connection', (socket: Socket) => {
    inProgress.set(socket, new Set());
    socket.once('close', () => inProgress.delete(socket));
  });
  // the body is read before this hook, and an error in reading it goes straight to onSend
  // (https://fastify.dev/docs/latest/Reference/Lifecycle/)
  app.addHook('preValidation', async ({ raw }) => void inProgress.get(raw.socket)?.add(raw));
  app.addHook('onSend', async ({ raw }, reply) => {
    const requests = inProgress.get(raw.socket)?.add(raw);
    // nothing more is answered on the connection after this header (https://www.rfc-editor.org/rfc/rfc9112#section-9.6)
    if (stopping && requests?.size === 1) reply.header('connection', 'close');
  });
  app.addHook('onResponse', async ({ raw }) => {
    const requests = inProgress.get(raw.socket);
    requests?.delete(raw);
    // not `end`, which waits for the client to close its side too (https://nodejs.org/api/net.html#socketdestroysoon)
    if (stopping && requests?.size === 0) raw.socket.destroySoon();
  });
  app.addHook('preClose', async () => {
    stopping = true;
    for (const [socket, requests] of inProgress) if (requests.size === 0) socket.destroy();
  });
}

/**
 * Serves one module's routes and, when it closes, waits for their handlers. A client that leaves ends its connection but
 * not the handler, which still needs the resources; the app releases those after its plugins closed (R-OPS-011).
 */
const pluginOf = (routes: readonly Route[]) => async (scope: FastifyInstance) => {
  const running = new Set<Promise<unknown>>();
  scope.addHook('onClose', async () => void (await Promise.allSettled(running)));
  for (const { operation, handle } of routes) {
    registerRoute(scope, {
      operation,
      handle: async (request) => {
        const answer = handle(request);
        running.add(answer);
        return answer.finally(() => running.delete(answer));
      },
    });
  }
};

/**
 * The HTTP app with every module's routes under `/api`, not yet listening. Each module is an encapsulated plugin.
 * Fastify's own logger stays off, because it logs addresses, which can hold what a customer typed (R-SEC-010).
 * `describe` is for generating the OpenAPI document (apps/server/src/openapi.ts); a server that listens leaves it out.
 */
export function createApp(
  telemetry: Telemetry,
  modules: readonly Module[],
  { describe = false }: { readonly describe?: boolean } = {},
): FastifyInstance {
  const app = Fastify({
    genReqId: () => randomUUID(),
    exposeHeadRoutes: false,
    requestTimeout: REQUEST_TIMEOUT_MS,
    // an address the router cannot read reaches no hook and no handler
    // (https://fastify.dev/docs/latest/Reference/Server/#frameworkerrors)
    frameworkErrors: (_error, request, reply) => openRequest(telemetry, request, reply, () => sendNotFound(reply)),
  });
  installZodBridge(app);
  closeConnectionsWhenStopping(app);
  traceRequests(app, telemetry);
  answerErrors(app, telemetry.logger('http'));
  if (describe) describeRoutes(app);
  for (const { routes = [] } of modules) app.register(pluginOf(routes), { prefix: API_PREFIX });
  return app;
}
