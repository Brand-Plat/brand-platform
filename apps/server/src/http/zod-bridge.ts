import { type Operation, problemBody } from '@repo/contracts';
import { pendingStates, problems } from '@repo/errors';
import type { FastifyInstance, FastifyReply, FastifyRequest, HTTPMethods } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  jsonSchemaTransform,
  jsonSchemaTransformObject,
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import { z } from 'zod';
import { API_PREFIX, ProblemError, type Route } from '../module.ts';

type Issue = { readonly keyword: string; readonly instancePath: string };

const PENDING_STATUS = 202;

/** Whether a JSON number is whole as written: `235500.00000000001` is not, though it is read as 235500 (docs/api/API_GUIDELINES.md). */
function isWholeAsWritten(source: string): boolean {
  const [, whole = '', fraction = '', exponent = '0'] = /^-?(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(source) ?? [];
  const decimals = fraction.length - Number(exponent);
  return decimals <= 0 || !/[1-9]/.test(`${whole}${fraction}`.slice(-decimals));
}

function hasRoundedNumber(json: string): boolean {
  let found = false;
  JSON.parse(json, (_key, value: unknown, context?: { source?: string }) => {
    if (Number.isInteger(value) && context?.source && !isWholeAsWritten(context.source)) found = true;
    return value;
  });
  return found;
}

/**
 * Refuses a body with a fraction that reading would round to a whole number, because a contract sees only the result and
 * would take it as an amount (docs/architecture/DATA_CONVENTIONS.md).
 */
function refuseRoundedNumbers(app: FastifyInstance): void {
  const parse = app.getDefaultJsonParser('error', 'error');
  app.addContentTypeParser<string>('application/json', { parseAs: 'string' }, (request, json, done) =>
    parse(request, json, (error, body) => {
      if (error || !hasRoundedNumber(json)) return done(error, body);
      return done(
        new ProblemError('VALIDATION_FAILED', [{ field: 'body', detail: 'A number has too many decimals.' }]),
      );
    }),
  );
}

/** Makes Fastify check requests and answers with the Zod schemas of the contracts (ADR-0055 Decision 5). */
export function installZodBridge(app: FastifyInstance): void {
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  refuseRoundedNumbers(app);
}

/**
 * Makes the app describe the routes registered after this call; `app.swagger()` then gives the OpenAPI document (ADR-0055
 * Decision 4). The plugin is loaded here and not at the top, so that a server never loads it.
 */
export function describeRoutes(app: FastifyInstance): void {
  app.register(import('@fastify/swagger'), {
    openapi: {
      openapi: '3.1.0',
      // fixed, so that the document changes only when a contract does (G-019)
      info: { title: 'Shop API', version: '0.0.0' },
      servers: [{ url: API_PREFIX }],
    },
    transform: jsonSchemaTransform,
    transformObject: jsonSchemaTransformObject,
    // true would change the constants in the paths and not those in the components (https://github.com/fastify/fastify-swagger)
    convertConstToEnum: false,
  });
}

/** The reasons a contract refused the request; undefined when the error is another one. */
export const contractIssues = (error: unknown): readonly Issue[] | undefined =>
  hasZodFastifySchemaValidationErrors(error) ? error.validation : undefined;

/** A colon of the path itself is written twice (https://fastify.dev/docs/latest/Reference/Routes/#url-building). */
const fastifyPath = (path: string) => path.replaceAll(':', '::').replace(/\{(\w+)\}/g, ':$1');

const paramsOf = (path: string) =>
  z.strictObject(Object.fromEntries([...path.matchAll(/\{(\w+)\}/g)].map(([, name = '']) => [name, z.string()])));

const isPending = (code: unknown) => typeof code === 'string' && Object.hasOwn(pendingStates, code);

const statusOf = (code: string) => Object.entries(problems).find(([name]) => name === code)?.[1].status;

/** Every status the route can send (ADR-0055 Decision 3). A task that adds a refusal to every route, such as 429, adds it here. */
function responsesOf({ success, response, errors }: Operation) {
  const statuses = [...errors, 'VALIDATION_FAILED', 'SYSTEM_INTERNAL_ERROR'].map(statusOf);
  const refusal = { content: { 'application/problem+json': { schema: problemBody } } };
  return {
    ...Object.fromEntries(statuses.flatMap((status) => (status ? [[status, refusal]] : []))),
    ...(response && errors.some(isPending) && { [PENDING_STATUS]: response }),
    // null says that there is no body (https://github.com/fastify/fastify-swagger#empty-body-responses)
    [success]: response ?? z.null(),
  };
}

/**
 * Turns the handler's answer into text here, because Fastify sends text, bytes, a stream or nothing without looking at
 * the response schema. An answer that waits for a decision has status 202 (docs/api/error-catalogue.yaml).
 */
function sendAnswer(reply: FastifyReply, { response, success }: Operation, answer: unknown): FastifyReply {
  if (!response) return reply.code(success).send();
  const status = isPending(Object(answer).stateCode) ? PENDING_STATUS : success;
  const serialize = reply.getSerializationFunction(String(status));
  if (!serialize) throw new Error('the contract lists no pending state');
  const text = serialize(answer as Record<string, unknown>);
  return reply.code(status).type('application/json; charset=utf-8').send(text);
}

/** Nothing checks sign-in, permissions or keys yet, so a route that needs one is not served (TM-006; T0-034, T0-035, T0-032). */
function requireNoMissingCheck({ id, auth, idempotencyKey }: Operation): void {
  if (auth.kind !== 'public' && auth.kind !== 'internal')
    throw new Error(`${id} needs the auth kind ${auth.kind}, which the server cannot check yet`);
  if (idempotencyKey) throw new Error(`${id} needs an Idempotency-Key, which the server cannot check yet`);
}

/**
 * Whether the client sent more than an empty object. Fastify leaves the body of a GET unread, so there the headers tell
 * (https://www.rfc-editor.org/rfc/rfc9112#section-6).
 */
function hasBody({ body, headers }: FastifyRequest): boolean {
  if (body !== undefined) return JSON.stringify(body) !== '{}';
  return headers['transfer-encoding'] !== undefined || Number(headers['content-length'] ?? 0) > 0;
}

/**
 * Serves a route at its contract's path and method. Its schemas check the request, what they do not name is refused, and
 * an unknown field of the answer is dropped (docs/api/contracts/README.md).
 */
export function registerRoute(app: FastifyInstance, { operation, handle }: Route): void {
  requireNoMissingCheck(operation);
  const { id, method, path, query, body, errors } = operation;
  app.route({
    method: method as HTTPMethods,
    url: fastifyPath(path),
    config: { template: `${app.prefix}${path}` },
    schema: {
      // read by the OpenAPI document only (ADR-0055)
      ...{ operationId: id, 'x-error-codes': errors },
      params: paramsOf(path),
      querystring: query ?? z.strictObject({}),
      ...(body && { body }),
      response: responsesOf(operation),
    },
    handler: async (request, reply) => {
      if (!body && hasBody(request))
        throw new ProblemError('VALIDATION_FAILED', [{ field: 'body', detail: 'This route takes no body.' }]);
      const answer = await handle({
        params: request.params as Record<string, string>,
        query: query && request.query,
        body: body && request.body,
      });
      return sendAnswer(reply, operation, answer);
    },
  });
}
