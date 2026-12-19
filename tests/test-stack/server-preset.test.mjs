// ADR-0032 Decision 1: the server's Vitest preset compiles with SWC (unplugin-swc), so decorator metadata, which NestJS
// injection reads, is emitted. The fixture records what the compiled class passes to Reflect.metadata.
// Run: node --test tests/test-stack/server-preset.test.mjs (after pnpm install).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MODULES = join(ROOT, 'packages/test-support/node_modules');
const PRESET = pathToFileURL(join(ROOT, 'packages/test-support/src/server-preset.ts')).href;

const TSCONFIG = JSON.stringify({ compilerOptions: { target: 'es2024', module: 'nodenext', experimentalDecorators: true, emitDecoratorMetadata: true } });
const WITH_PRESET = `import { serverPreset } from ${JSON.stringify(PRESET)};\nexport default { ...serverPreset(), test: { include: ['apps/**/*.test.ts'] } };\n`;
const WITHOUT_PRESET = "export default { test: { include: ['apps/**/*.test.ts'] } };\n";
const FIXTURE = `import { expect, test } from 'vitest';

const recorded: unknown[] = [];
// A stand-in for reflect-metadata: the compiled decorator calls Reflect.metadata(key, value) when it exists.
Object.assign(Reflect, { metadata: (key: string, value: unknown) => () => { recorded.push([key, value]); } });

class Clock {}
function inject(): ParameterDecorator {
  return () => undefined;
}
class Service {
  constructor(@inject() readonly clock: Clock) {}
}

test('records the constructor parameter types', () => {
  expect(Service).toBeDefined();
  expect(recorded).toContainEqual(['design:paramtypes', [Clock]]);
});
`;

function run(config) {
  const dir = mkdtempSync(join(tmpdir(), 'server-preset-'));
  const files = { 'tsconfig.json': TSCONFIG, 'vitest.config.mjs': config, 'apps/server/src/service.test.ts': FIXTURE };
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  const link = join(dir, 'node_modules');
  symlinkSync(MODULES, link, 'junction');
  try {
    const r = spawnSync(process.execPath, [join(MODULES, 'vitest/vitest.mjs'), 'run'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CI: '1' } });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  } finally {
    unlinkSync(link); // remove the link itself first, so the cleanup never reaches the real folder
    rmSync(dir, { recursive: true, force: true });
  }
}

test('ADR-0032: the server preset emits decorator metadata and the default transform does not', () => {
  const withPreset = run(WITH_PRESET);
  assert.equal(withPreset.code, 0, withPreset.out);
  assert.match(withPreset.out, /1 passed/);
  const without = run(WITHOUT_PRESET);
  assert.notEqual(without.code, 0, `without the preset the metadata must be missing: ${without.out}`);
});
