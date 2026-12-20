// Spike-only probes, hidden from the OpenAPI document: an Order the schema rejects (AC-11) and the created-order count
// the benchmark compares with the requests it sent (AC-17).
import { INVALID_ORDER, Order, type OrderDesk } from '@repo/s001-sample';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

export function registerProbeRoutes(app: FastifyInstance, desk: OrderDesk): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  typed.get(
    '/api/spike-probes/invalid-order',
    { schema: { hide: true, response: { 200: Order } } },
    async () => INVALID_ORDER,
  );
  typed.get(
    '/api/spike-probes/stats',
    { schema: { hide: true, response: { 200: z.object({ ordersCreated: z.int() }) } } },
    async () => ({ ordersCreated: desk.created }),
  );
}
