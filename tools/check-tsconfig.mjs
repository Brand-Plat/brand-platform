#!/usr/bin/env node
// TypeScript flag-set gate (ADR-0033). No dependencies.
//
//   node tools/check-tsconfig.mjs [--root DIR]
//
// The shared base packages/config-ts/base.json defines the required flag set. Every other tsconfig under apps/ and
// packages/ must reach the base through its extends chain and must not weaken any required flag. The decorator
// flags are allowed only below apps/server. Before the monorepo exists (no tsconfig under apps/ or packages/) the
// check reports that and passes; once one exists the base is required. A package with TypeScript files needs a
// package.json, a tsconfig.json and a typecheck script that runs tsc: `pnpm typecheck` (turbo) silently skips a
// package without the script.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REQUIRED = {
  strict: true,
  noUncheckedIndexedAccess: true,
  exactOptionalPropertyTypes: true,
  noImplicitOverride: true,
  noImplicitReturns: true,
  noFallthroughCasesInSwitch: true,
  noUnusedLocals: true,
  noUnusedParameters: true,
  verbatimModuleSyntax: true,
  isolatedModules: true,
  forceConsistentCasingInFileNames: true,
  noUncheckedSideEffectImports: true,
  allowUnreachableCode: false,
  allowUnusedLabels: false,
  // TypeScript 7 always orders types this way; setting it makes the TypeScript 6.0 API that lint tools use agree.
  stableTypeOrdering: true,
};
const DECORATOR_FLAGS = ['experimentalDecorators', 'emitDecoratorMetadata'];
const BASE = 'packages/config-ts/base.json';
const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', 'fixtures', '.next', '.turbo']);

export function parseJsonc(text) {
  let out = '';
  let i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < n && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j + 1;
    } else if (ch === '/' && text[i + 1] === '/') {
      while (i < n && text[i] !== '\n') i += 1;
    } else if (ch === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end === -1 ? n : end + 2;
    } else {
      out += ch;
      i += 1;
    }
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
}

function find(root, dir, out) {
  let entries;
  try { entries = readdirSync(path.join(root, dir), { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    const rel = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) { if (!SKIP.has(entry.name) && !entry.name.startsWith('.')) find(root, rel, out); }
    else if (/^tsconfig(\..+)?\.json$/.test(entry.name) || rel === BASE) out.push(rel);
  }
}

function workspacePackages(root) {
  const map = new Map();
  for (const top of ['apps', 'packages']) {
    const dir = path.join(root, top);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      const file = path.join(dir, name, 'package.json');
      if (existsSync(file)) {
        const manifest = JSON.parse(readFileSync(file, 'utf8'));
        if (manifest.name) map.set(manifest.name, `${top}/${name}`);
      }
    }
  }
  return map;
}

function resolveExtends(root, fromRel, spec, packages) {
  if (spec.startsWith('.')) {
    let target = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), spec));
    if (!target.endsWith('.json')) target += '.json';
    return target;
  }
  const parts = spec.split('/');
  const name = spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
  const rest = parts.slice(spec.startsWith('@') ? 2 : 1).join('/');
  if (packages.has(name)) {
    const target = path.posix.join(packages.get(name), rest || 'tsconfig.json');
    return target.endsWith('.json') ? target : `${target}.json`;
  }
  return null;
}

function effective(root, rel, packages, seen = new Set()) {
  if (seen.has(rel)) return { options: {}, reachesBase: false, external: false, cycle: true };
  seen.add(rel);
  const full = path.join(root, rel);
  if (!existsSync(full)) return { options: {}, reachesBase: false, external: true, cycle: false };
  const config = parseJsonc(readFileSync(full, 'utf8'));
  let options = {};
  let reachesBase = rel === BASE;
  let external = false;
  const parents = [].concat(config.extends ?? []);
  for (const spec of parents) {
    const target = resolveExtends(root, rel, spec, packages);
    if (!target) { external = true; continue; }
    const parent = effective(root, target, packages, new Set(seen));
    options = { ...options, ...parent.options };
    reachesBase ||= parent.reachesBase;
    external ||= parent.external;
  }
  options = { ...options, ...(config.compilerOptions ?? {}) };
  return { options, reachesBase, external, cycle: false };
}

function hasTypeScript(root, dir) {
  let entries;
  try { entries = readdirSync(path.join(root, dir), { withFileTypes: true }); } catch { return false; }
  return entries.some((entry) => (entry.isDirectory()
    ? !SKIP.has(entry.name) && !entry.name.startsWith('.') && hasTypeScript(root, path.posix.join(dir, entry.name))
    : /\.tsx?$/.test(entry.name)));
}

function checkTypecheckScripts(root, problems) {
  for (const top of ['apps', 'packages']) {
    if (!existsSync(path.join(root, top))) continue;
    for (const name of readdirSync(path.join(root, top))) {
      const dir = `${top}/${name}`;
      if (!hasTypeScript(root, dir)) continue;
      const manifestFile = path.join(root, dir, 'package.json');
      if (!existsSync(manifestFile)) {
        problems.push({ file: dir, message: 'has TypeScript files but no package.json, so the workspace never type-checks it' });
        continue;
      }
      if (!existsSync(path.join(root, dir, 'tsconfig.json'))) problems.push({ file: dir, message: 'has TypeScript files but no tsconfig.json' });
      const script = JSON.parse(readFileSync(manifestFile, 'utf8')).scripts?.typecheck ?? '';
      if (!script.split('&&').some((part) => /^tsc(\s|$)/.test(part.trim()))) {
        problems.push({ file: `${dir}/package.json`, message: 'has TypeScript files but no typecheck script that runs tsc, so pnpm typecheck skips it' });
      }
    }
  }
}

export function check(root) {
  const problems = [];
  const files = [];
  for (const top of ['apps', 'packages']) find(root, top, files);
  const configs = files.filter((f) => f !== BASE);
  if (configs.length === 0 && !existsSync(path.join(root, BASE))) {
    return { problems, notice: 'no tsconfig under apps/ or packages/ yet (T0-010 creates the base)' };
  }
  if (!existsSync(path.join(root, BASE))) {
    problems.push({ file: BASE, message: 'the shared base is missing but workspace tsconfig files exist' });
    return { problems };
  }
  const packages = workspacePackages(root);
  const base = effective(root, BASE, packages);
  for (const [flag, value] of Object.entries(REQUIRED)) {
    if (base.options[flag] !== value) problems.push({ file: BASE, message: `${flag} must be ${value} in the shared base` });
  }
  for (const flag of DECORATOR_FLAGS) {
    if (base.options[flag]) problems.push({ file: BASE, message: `${flag} must not be set in the shared base; only apps/server may enable it` });
  }
  for (const rel of configs) {
    const result = effective(root, rel, packages);
    if (result.cycle) { problems.push({ file: rel, message: 'extends chain loops' }); continue; }
    if (!result.reachesBase) { problems.push({ file: rel, message: 'does not extend the shared base packages/config-ts/base.json' }); continue; }
    for (const [flag, value] of Object.entries(REQUIRED)) {
      if (result.options[flag] !== value) problems.push({ file: rel, message: `${flag} is ${result.options[flag]} but must be ${value}` });
    }
    for (const flag of DECORATOR_FLAGS) {
      if (result.options[flag] && !rel.startsWith('apps/server/')) problems.push({ file: rel, message: `${flag} is allowed only in apps/server` });
    }
  }
  checkTypecheckScripts(root, problems);
  return { problems };
}

function main(argv) {
  let root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--root') { root = path.resolve(argv[i + 1]); i += 1; } else { console.error(`unknown argument ${argv[i]}`); return 2; }
  }
  const { problems, notice } = check(root);
  for (const p of problems) console.log(`${p.file}: ${p.message}`);
  if (problems.length > 0) { console.log(`${problems.length} tsconfig problem(s)`); return 1; }
  console.log(notice ? `tsconfig OK: ${notice}` : 'tsconfig OK');
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
