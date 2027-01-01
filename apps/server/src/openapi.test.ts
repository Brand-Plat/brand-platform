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

    const document = await openApiDocument();

    const described = Object.entries(document.paths).flatMap(([path, methods]) =>
      Object.entries(methods).map(([method, one]) => [method, path, one.operationId, one['x-error-codes']]),
    );
    expect(document).toMatchObject({
      openapi: '3.1.0',
      info: { title: 'Shop API', version: '0.0.0' },
      servers: [{ url: '/api' }],
    });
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

  it('keeps a component that only other components reach', async () => {
    const inner = named('TestInner', z.object({ size: z.string() }));
    const middle = named('TestMiddle', z.object({ inner }));
    const outer = named('TestOuter', z.object({ middle }));

    const { components } = await documentOf(answering(outer));

    expect(Object.keys(components.schemas).sort()).toEqual(['Problem', 'TestInner', 'TestMiddle', 'TestOuter']);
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

  it('refuses a component without a name of ours inside one that has a name', async () => {
    const unnamed: z.ZodType = z.object({ parts: z.array(z.lazy(() => unnamed)) });
    const holder = named('TestHolder', z.object({ tree: unnamed }));

    await expect(documentOf(answering(holder))).rejects.toThrow(/has no name/);
  });
});

it('the served app describes nothing', async () => {
  const { app } = appWith({ operation: operations.getHealthLive, handle: async () => ({ status: 'OK' }) });

  await app.ready();

  expect(app.hasDecorator('swagger')).toBe(false);
  expect(app.printRoutes({ commonPrefix: false }).trim()).toBe('└── /api/health/live (GET)');
  await app.close();
});
