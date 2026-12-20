// The sample module's routes in arm B: every request and response passes through the shared Zod schemas.
import {
  CreateOrderRequest,
  Order,
  type OrderDesk,
  Problem,
  problemFromOutcome,
  requireIdempotencyKey,
  ValidationProblem,
} from '@repo/s001-sample';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

const problem = (description: string, schema: typeof Problem | typeof ValidationProblem) => ({
  description,
  content: { 'application/problem+json': { schema } },
});

export function registerOrderRoutes(app: FastifyInstance, desk: OrderDesk): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  typed.post(
    '/api/orders',
    {
      schema: {
        operationId: 'createOrder',
        body: CreateOrderRequest,
        response: {
          201: Order,
          400: problem('Idempotency-Key missing', Problem),
          404: problem('Offer not found', Problem),
          409: problem('Idempotency key reused, or the price changed', Problem),
          422: problem('Validation failed', ValidationProblem),
          500: problem('Internal error', Problem),
        },
      },
    },
    async (request, reply) => {
      const key = requireIdempotencyKey(request.headers['idempotency-key']);
      const outcome = desk.place(key, request.body);
      if (outcome.kind === 'created' || outcome.kind === 'replayed') return reply.code(201).send(outcome.order);
      throw problemFromOutcome(outcome);
    },
  );
  typed.get(
    '/api/health',
    { schema: { operationId: 'health', response: { 200: z.object({ status: z.literal('ok') }) } } },
    async () => ({ status: 'ok' as const }),
  );
}
