import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { expect, it } from 'vitest';

type Dependencies = Record<string, string>;
type Manifest = { name: string; version: string; dependencies?: Dependencies; optionalDependencies?: Dependencies };

function manifestOf(name: string, from: string): string {
  for (const base of createRequire(from).resolve.paths(name) ?? []) {
    const file = path.join(base, name, 'package.json');
    if (existsSync(file)) return realpathSync(file);
  }
  throw new Error(`${name} is not installed for ${from}`);
}

function productionTree(file: string, seen = new Map<string, string>()): Map<string, string> {
  const manifest = JSON.parse(readFileSync(file, 'utf8')) as Manifest;
  for (const name of Object.keys({ ...manifest.dependencies, ...manifest.optionalDependencies })) {
    const child = manifestOf(name, file);
    const { version } = JSON.parse(readFileSync(child, 'utf8')) as Manifest;
    if (seen.has(`${name}@${version}`)) continue;
    seen.set(`${name}@${version}`, version);
    productionTree(child, seen);
  }
  return seen;
}

it('every OpenTelemetry package in the production tree is stable', () => {
  const tree = [...productionTree(path.join(import.meta.dirname, '..', 'package.json'))];
  const otel = tree.filter(([key]) => key.startsWith('@opentelemetry/'));
  expect(otel.length).toBeGreaterThanOrEqual(5);
  expect(otel.filter(([, version]) => /^0\.|-/.test(version))).toEqual([]);
});

it('no source file imports an experimental entry point of a stable package', () => {
  const sources = readdirSync(import.meta.dirname, { encoding: 'utf8', recursive: true }).filter(
    (f) => f.endsWith('.ts') && !f.endsWith('.test.ts'),
  );
  const text = sources.map((f) => readFileSync(path.join(import.meta.dirname, f), 'utf8')).join('\n');
  expect(text).toContain("from '@opentelemetry/api'");
  expect(text).not.toMatch(/@opentelemetry\/[a-z-]+\/(?:experimental|incubating)/);
});
