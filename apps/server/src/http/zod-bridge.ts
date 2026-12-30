import type { FastifyInstance, HTTPMethods } from 'fastify';
import { hasZodFastifySchemaValidationErrors, serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import type { Route } from '../module.ts';

type Issue = { readonly keyword: string; readonly instancePath: string };

/** Makes Fastify check requests and answers with the Zod schemas of the contracts (ADR-0055 Decision 5). */
export function installZodBridge(app: FastifyInstance): void {
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
}

/** The reasons a contract refused the request; undefined when the error is another one. */
export const contractIssues = (error: unknown): readonly Issue[] | undefined =>
  hasZodFastifySchemaValidationErrors(error) ? error.validation : undefined;

/** A colon of the path itself is written twice (https://fastify.dev/docs/latest/Reference/Routes/#url-building). */
const fastifyPath = (path: string) => path.replaceAll(':', '::').replace(/\{(\w+)\}/g, ':$1');

/** Serves a route at its contract's path and method; its schemas check the request and drop unknown fields of the answer. */
export function registerRoute(app: FastifyInstance, { operation, handle }: Route): void {
  const { method, path, query, body, response, success } = operation;
  app.route({
    method: method as HTTPMethods,
    url: fastifyPath(path),
    config: { template: `${app.prefix}${path}` },
    schema: {
      ...(query && { querystring: query }),
      ...(body && { body }),
      ...(response && { response: { [success]: response } }),
    },
    handler: async (request, reply) => {
      reply.code(success);
      return handle({ params: request.params as Record<string, string>, query: request.query, body: request.body });
    },
  });
}
