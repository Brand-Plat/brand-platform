import { Server } from 'node:net';
import { type Operation, operations } from '@repo/contracts';
import { named } from '@repo/contracts/fields';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { z } from 'zod';
import { appWith, withoutChecks } from '../test/run-http.ts';
import { openApiDocument } from './openapi.ts';

const documentOf = (operation: Operation) =>
  openApiDocument({
    resources: [],
    modules: () => [{ facade: {}, routes: [{ operation, handle: async () => undefined }] }],
  });
const answering = (response: z.ZodType): Operation => ({ ...operations.getHealthLive, response });

describe('the OpenAPI document', () => {
  it('describes exactly the routes the shipped modules register, without listening', async () => {
    const listen = vi.spyOn(Server.prototype, 'listen').mockImplementation(() => {
      throw new Error('a port was opened');
    });
    onTestFinished(() => listen.mockRestore());

    const { openapi, servers, paths } = await openApiDocument();

    const described = Object.entries(paths).flatMap(([path, methods]) =>
      Object.entries(methods).map(([method, one]) => [method, path, one.operationId, one['x-error-codes']]),
    );
    expect({ openapi, servers }).toEqual({ openapi: '3.1.0', servers: [{ url: '/api' }] });
    expect(described).toEqual([
      ['get', '/health/live', 'getHealthLive', []],
      ['get', '/health/ready', 'getHealthReady', ['SYSTEM_MAINTENANCE']],
    ]);
  });

  it('opens no resource of the server', async () => {
    const open = async () => {
      throw new Error('a resource was opened');
    };

    const { paths } = await openApiDocument({ resources: [open], modules: () => [] });

    expect(paths).toEqual({});
  });
});

describe('the components of the document', () => {
  it('keeps only the components a route reaches', async () => {
    const { components } = await documentOf(withoutChecks(operations.setPrice));

    expect(Object.keys(components.schemas).sort()).toEqual([
      'NotNegativeRequestMoneyInput',
      'PositiveRequestMoneyInput',
      'Problem',
      'SetPriceRequestInput',
      'SetPriceResponse',
    ]);
  });

  it('refers to a nested named schema', async () => {
    const { components } = await documentOf(withoutChecks(operations.setPrice));

    expect(components.schemas.SetPriceRequestInput).toHaveProperty(
      ['properties', 'price', '$ref'],
      '#/components/schemas/NotNegativeRequestMoneyInput',
    );
  });

  it('names a schema that holds itself', async () => {
    const tree: z.ZodType = named('TestTree', z.object({ parts: z.array(z.lazy(() => tree)) }));

    const { components } = await documentOf(answering(tree));

    expect(Object.keys(components.schemas).sort()).toEqual(['Problem', 'TestTree']);
  });

  it('refuses a component without a name of ours', async () => {
    const unnamed: z.ZodType = z.object({ parts: z.array(z.lazy(() => unnamed)) });

    await expect(documentOf(answering(z.object({ tree: unnamed })))).rejects.toThrow(/has no name/);
  });
});

it('the served app describes nothing', async () => {
  const { app } = appWith({ operation: operations.getHealthLive, handle: async () => ({ status: 'OK' }) });

  await app.ready();

  expect(app.hasDecorator('swagger')).toBe(false);
  expect(app.printRoutes()).not.toMatch(/openapi|documentation|json/);
  await app.close();
});
