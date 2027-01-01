import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

type Source = { file: string; text: string };

const root = path.resolve(import.meta.dirname, '../../..');
const SKIPPED = ['**/node_modules', '**/.next', '**/dist', '**/coverage'];

function sourcesIn(folder: string): Source[] {
  return globSync(`${folder}/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}`, { cwd: root, exclude: SKIPPED }).map((found) => {
    const file = found.replaceAll('\\', '/');
    return { file, text: readFileSync(path.join(root, file), 'utf8') };
  });
}

const matching = (sources: Source[], pattern: RegExp) =>
  sources.filter(({ text }) => pattern.test(text)).map(({ file }) => file);

const serverSources = sourcesIn('apps/server/src').filter(({ file }) => !file.endsWith('.test.ts'));
const planted = (text: string) => ({ file: 'planted.ts', text });

describe('module factories are called only by the composition root', () => {
  const named = /(?<!function )\bcreate[A-Z]\w*Module\b/;

  it('in the server', () => {
    expect(matching(serverSources, named)).toEqual(['apps/server/src/composition-root.ts']);
  });

  it.each([
    'const orders = createOrdersModule({ log });',
    'const orders = createOrdersModule<Log>({ log });',
    "import { createOrdersModule as make } from './modules/orders/index.ts';",
  ])('and %s elsewhere is reported', (text) => {
    expect(matching([planted(text)], named)).toEqual(['planted.ts']);
  });
});

describe('process.env is read only at the entrypoints', () => {
  const member = /\bprocess\s*(?:\?\.|\.)\s*env\b|\bprocess\s*(?:\?\.)?\[/;
  const imported = /\benv\b[^;]*from '(?:node:)?process'/;
  const destructured = /\{[^}]*\benv\b[^}]*\}[^=;]*=\s*(?:globalThis\s*\.\s*)?process\b/;
  const read = new RegExp([member, imported, destructured].map(({ source }) => source).join('|'));
  const allowed = (file: string) =>
    /^apps\/server\/src\/(?:main|worker)\.ts$/.test(file) || file.startsWith('apps/server/src/config/');

  it('in the server', () => {
    const readers = matching(serverSources, read);

    expect(readers).toEqual(expect.arrayContaining(['apps/server/src/main.ts', 'apps/server/src/worker.ts']));
    expect(readers.filter((file) => !allowed(file))).toEqual([]);
  });

  it.each([
    'const { HTTP_PORT } = process.env;',
    "process['env']",
    "import { env } from 'node:process';",
    'const { env } = process;',
    'const { pid, env: settings }: NodeJS.Process = globalThis.process;',
  ])('and %s elsewhere is reported', (text) => {
    expect(matching([planted(text)], read)).toEqual(['planted.ts']);
  });
});

describe('only zod-bridge.ts imports the bridge', () => {
  const bridge = ['fastify', 'type', 'provider', 'zod'].join('-');
  const imported = new RegExp(`(?:\\bfrom|\\bimport(?:Actual)?|\\brequire)\\s*\\(?\\s*['"\`]${bridge}`);
  const scanned = ['apps', 'packages', 'tools', 'tests'].map((folder) => ({ folder, sources: sourcesIn(folder) }));

  it('in apps, packages, tools and tests', () => {
    const everySource = scanned.flatMap(({ sources }) => sources);

    expect(scanned.map(({ sources }) => sources.length > 0)).toEqual([true, true, true, true]);
    expect(matching(everySource, imported)).toEqual(['apps/server/src/http/zod-bridge.ts']);
  });

  it.each(scanned)('and an import planted in $folder is reported', ({ sources: [first] }) => {
    const quoted = `'${bridge}'`;
    const forms = [
      `import { a } from ${quoted}`,
      `export * from ${quoted}`,
      `await import(${quoted})`,
      `await vi.importActual(${quoted})`,
    ];
    const reported = forms.map((form) =>
      matching([{ file: first?.file ?? '', text: `${first?.text}\n${form};` }], imported),
    );

    expect(reported).toEqual(forms.map(() => [first?.file]));
  });
});

describe('only the OpenAPI generation describes the routes', () => {
  // `describe` as an option, not the word in a comment or the method of a Zod schema (T0-171)
  const describing = /[{,]\s*describe\s*[:,}]|\bdescribeRoutes\b|\bopenApiDocument\b|@fastify\/swagger/;

  it('in the server', () => {
    expect(matching(serverSources, describing).sort()).toEqual([
      'apps/server/src/http/app.ts',
      'apps/server/src/http/zod-bridge.ts',
      'apps/server/src/openapi.ts',
    ]);
  });

  it.each([
    'const app = createApp(telemetry, root.modules, { describe: true });',
    'const app = createApp(telemetry, root.modules, { limits, describe });',
    'describeRoutes(app);',
    "await app.register(import('@fastify/swagger'));",
    'const document = await openApiDocument();',
  ])('and %s elsewhere is reported', (text) => {
    expect(matching([planted(text)], describing)).toEqual(['planted.ts']);
  });

  it.each(['// Two sentences describe the order.', "const note = z.string().describe('a note');"])(
    'and %s is not',
    (text) => {
      expect(matching([planted(text)], describing)).toEqual([]);
    },
  );
});

describe('the OpenAPI document does not depend on a package version', () => {
  const version = /package\.json|npm_package_/;
  const sources = [...serverSources, ...sourcesIn('tools/openapi')];

  it('in the server and the generator', () => {
    expect(sources.map(({ file }) => file)).toContain('tools/openapi/generate.mjs');
    expect(matching(sources, version)).toEqual([]);
  });

  it.each([
    "import { version } from '../../package.json' with { type: 'json' };",
    'const version = process.env.npm_package_version;',
  ])('and %s is reported', (text) => {
    expect(matching([planted(text)], version)).toEqual(['planted.ts']);
  });
});

const folder = path.join(import.meta.dirname, 'modules');
const template = readFileSync(path.join(folder, 'README.md'), 'utf8');

it('the module template covers folders, factory, routes, jobs and tests', () => {
  const headings = [...template.matchAll(/^## (.+)$/gm)].map(([, heading]) => heading);

  expect(headings).toEqual(['Folders', 'Factory', 'Routes', 'Jobs', 'Tests']);
  expect(template).toContain('`create<Name>Module(deps)`');
});

it('every path the module template names exists', () => {
  const named = [...template.matchAll(/\]\(([^)#]+)/g)]
    .map(([, link = '']) => link)
    .filter((l) => !l.startsWith('http'));

  expect(named).toEqual(expect.arrayContaining(['config/index.ts', 'config/http/health.ts', '../module.ts']));
  expect(named.filter((link) => !existsSync(path.resolve(folder, link)))).toEqual([]);
});
