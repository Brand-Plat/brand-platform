// Arm B's explicit composition root (ADR-0004 Consequences): plain Fastify, the shared order desk passed in, no container.
import fastifySwagger from '@fastify/swagger';
import { type OrderDesk, randomTraceId } from '@repo/s001-sample';
import fastify from 'fastify';
import {
  jsonSchemaTransform,
  jsonSchemaTransformObject,
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import { registerOrderRoutes } from './orders.routes.js';
import { registerProbeRoutes } from './probe.routes.js';
import { registerProblemHandler } from './problem.handler.js';
import { registerTraceId } from './trace-id.js';

export interface AppOptions {
  desk: OrderDesk;
  // `stream` lets a test read the pino lines; production passes LOGGER_OPTIONS only (a type, no emitted code)
  logger: false | { level: string; stream?: { write(line: string): void } };
  generateTraceId?: () => string;
}

export async function buildApp({ desk, logger, generateTraceId = randomTraceId }: AppOptions) {
  const app = fastify({ logger });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(fastifySwagger, {
    openapi: { openapi: '3.1.0', info: { title: 'S-001 sample module (arm B)', version: '0.0.0' } },
    transform: jsonSchemaTransform,
    transformObject: jsonSchemaTransformObject,
  });
  registerTraceId(app, generateTraceId);
  registerProblemHandler(app);
  registerOrderRoutes(app, desk);
  registerProbeRoutes(app, desk);
  await app.ready();
  return app;
}
