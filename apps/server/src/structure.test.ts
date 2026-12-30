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
  const call = /(?<!function )\bcreate[A-Z]\w*Module\(/;

  it('in the server', () => {
    expect(matching(serverSources, call)).toEqual(['apps/server/src/composition-root.ts']);
  });

  it('and a call elsewhere is reported', () => {
    expect(matching([planted('const orders = createOrdersModule({ log });')], call)).toEqual(['planted.ts']);
  });
});

describe('process.env is read only at the entrypoints', () => {
  const read = /\bprocess\s*(?:\?\.|\.)\s*env\b|\bprocess\[|\benv\b[^;]*from 'node:process'/;
  const allowed = (file: string) =>
    /^apps\/server\/src\/(?:main|worker)\.ts$/.test(file) || file.startsWith('apps/server/src/config/');

  it('in the server', () => {
    const readers = matching(serverSources, read);

    expect(readers).toEqual(expect.arrayContaining(['apps/server/src/main.ts', 'apps/server/src/worker.ts']));
    expect(readers.filter((file) => !allowed(file))).toEqual([]);
  });

  it.each(['const { HTTP_PORT } = process.env;', "process['env']", "import { env } from 'node:process';"])(
    'and %s elsewhere is reported',
    (text) => {
      expect(matching([planted(text)], read)).toEqual(['planted.ts']);
    },
  );
});

describe('only zod-bridge.ts imports the bridge', () => {
  const bridge = ['fastify', 'type', 'provider', 'zod'].join('-');
  const imported = new RegExp(`(?:\\bfrom|\\bimport|\\brequire)\\s*\\(?\\s*['"\`]${bridge}`);
  const folders = ['apps', 'packages', 'tools', 'tests'];

  it('in apps, packages, tools and tests', () => {
    const scanned = folders.map((folder) => sourcesIn(folder));

    expect(scanned.map((sources) => sources.length > 0)).toEqual([true, true, true, true]);
    expect(matching(scanned.flat(), imported)).toEqual(['apps/server/src/http/zod-bridge.ts']);
  });

  it.each(folders)('and an import planted in %s is reported', (folder) => {
    const [first] = sourcesIn(folder);
    const quoted = `'${bridge}'`;
    const forms = [`import { a } from ${quoted}`, `export * from ${quoted}`, `await import(${quoted})`];
    const reported = forms.map((form) =>
      matching([{ file: first?.file ?? '', text: `${first?.text}\n${form};` }], imported),
    );

    expect(reported).toEqual(forms.map(() => [first?.file]));
  });
});

it('every path the module template names exists', () => {
  const folder = path.join(import.meta.dirname, 'modules');
  const template = readFileSync(path.join(folder, 'README.md'), 'utf8');
  const named = [...template.matchAll(/\]\(([^)#]+)/g)]
    .map(([, link = '']) => link)
    .filter((l) => !l.startsWith('http'));

  expect(named).toEqual(expect.arrayContaining(['config/index.ts', 'config/http/health.ts', '../module.ts']));
  expect(named.filter((link) => !existsSync(path.resolve(folder, link)))).toEqual([]);
});
