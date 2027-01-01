import { startTelemetry } from '@repo/telemetry';
import { z } from 'zod';
import { compose, type Parts, shippedParts } from './composition-root.ts';
import { createApp } from './http/app.ts';
import { telemetryVocabulary } from './telemetry-vocabulary.ts';

type Described = { readonly operationId?: string; readonly 'x-error-codes'?: readonly string[] };

/** An OpenAPI 3.1 document; only the parts the code here reads are typed. */
export type OpenApiDocument = {
  readonly openapi: string;
  readonly servers: readonly { readonly url: string }[];
  readonly paths: Readonly<Record<string, Readonly<Record<string, Described>>>>;
  readonly components: { readonly schemas: Readonly<Record<string, unknown>> };
};

const COMPONENT = '#/components/schemas/';

function componentsIn(node: unknown): string[] {
  if (typeof node !== 'object' || node === null) return [];
  return Object.entries(node).flatMap(([key, value]) =>
    key === '$ref' && typeof value === 'string' ? [value.replace(COMPONENT, '')] : componentsIn(value),
  );
}

/** The bridge calls the request side of a schema `<name>Input` (ADR-0055 Decision 2). */
const hasOurName = (component: string) =>
  [component, component.replace(/Input$/, '')].some((name) => z.globalRegistry._idmap.has(name));

/** The bridge writes every named schema, once for requests and once for responses; this keeps those a route reaches (T0-171). */
function reachable({ paths, components }: OpenApiDocument): OpenApiDocument['components'] {
  const reached = new Set(componentsIn(paths));
  // a set also gives what is added to it during the loop (https://tc39.es/ecma262/#sec-set.prototype.foreach)
  for (const name of reached) {
    if (!hasOurName(name)) throw new Error(`the component ${name} has no name in packages/contracts; give it one`);
    for (const nested of componentsIn(components.schemas[name])) reached.add(nested);
  }
  return { schemas: Object.fromEntries(Object.entries(components.schemas).filter(([name]) => reached.has(name))) };
}

/**
 * The OpenAPI document of the routes the modules register, with the components those reach (ADR-0055 Decision 6). The
 * app is built but never listens, and no resource is opened, so a module must not use one while it is wired.
 */
export async function openApiDocument(parts: Parts = shippedParts): Promise<OpenApiDocument> {
  const telemetry = startTelemetry({
    service: 'server',
    env: 'ci',
    releaseId: 'openapi',
    vocabulary: telemetryVocabulary,
    destination: { write: () => undefined },
  });
  const root = await compose(telemetry, { ...parts, resources: [] });
  const app = createApp(telemetry, root.modules, { describe: true });
  app.addHook('onClose', () => root.stop());
  try {
    await app.ready();
    const document = app.swagger() as unknown as OpenApiDocument;
    return { ...document, components: reachable(document) };
  } finally {
    await app.close();
  }
}
