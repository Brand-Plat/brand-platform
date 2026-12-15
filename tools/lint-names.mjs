#!/usr/bin/env node
// File and folder naming gate for code (ADR-0030, docs/architecture/NAMING_CONVENTIONS.md).
// Usage: node tools/lint-names.mjs [rootDir]
// Checks every file under the monorepo roots below.
import { readdirSync, statSync } from 'node:fs';
import { join, relative, sep, basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOTS = ['apps', 'packages', 'services', 'infra'];
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', '.next', '.turbo', '.expo', 'coverage', 'generated', '.git']);
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MIGRATION = /^\d{14}_[a-z][a-z0-9]*(_[a-z0-9]+)*\.sql$/;
// Folders that frameworks require inside route trees (Next.js app router, Expo Router).
const ROUTE_DIR = /^(\[{1,2}\.{0,3}[a-zA-Z][a-zA-Z0-9]*\]{1,2}|\([a-z0-9-]+\)|_[a-z0-9-]+|@[a-z0-9-]+)$/;
// Files that frameworks require inside route trees.
const ROUTE_FILE = /^(\[{1,2}\.{0,3}[a-zA-Z][a-zA-Z0-9]*\]{1,2}|_[a-z0-9-]+|\+[a-z0-9-]+)$/;
const TEST_DIRS = new Set(['__tests__', '__mocks__', '__fixtures__']);
const FIXED_FILES = new Set(['README.md', 'LICENSE', 'CHANGELOG.md', 'Dockerfile', 'Makefile', 'CODEOWNERS']);

function inRouteTree(parts) {
  return parts.includes('app') && parts.indexOf('app') < parts.length - 1;
}

export function checkPath(relPath) {
  const parts = relPath.split('/');
  const errors = [];
  const dirs = parts.slice(0, -1);
  const file = parts[parts.length - 1];
  const route = inRouteTree(dirs.concat('x'));
  for (const d of dirs) {
    if (d.startsWith('.') || KEBAB.test(d) || TEST_DIRS.has(d)) continue;
    if (route && ROUTE_DIR.test(d)) continue;
    errors.push(`${relPath}: folder "${d}" must be kebab-case`);
  }
  if (FIXED_FILES.has(file) || file.startsWith('.')) return errors;
  if (relPath.includes('/migrations/') && file.endsWith('.sql')) {
    if (!MIGRATION.test(file)) errors.push(`${relPath}: migration names are <14-digit timestamp>_<snake_case>.sql`);
    return errors;
  }
  const ext = extname(file);
  const stem = basename(file, ext);
  const segments = stem.split('.');
  const first = segments[0];
  if (route && ROUTE_FILE.test(first)) return errors;
  const bad = segments.filter((s) => !KEBAB.test(s));
  if (bad.length > 0) errors.push(`${relPath}: file name "${file}" must be kebab-case (dotted role suffixes such as .service or .spec are allowed)`);
  return errors;
}

export function walk(root, dir = root, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(root, full, out);
    else out.push(relative(root, full).split(sep).join('/'));
  }
  return out;
}

export function lint(rootDir) {
  const errors = [];
  for (const top of ROOTS) {
    let files = [];
    try {
      files = walk(rootDir, join(rootDir, top));
    } catch {
      continue; // root not created yet
    }
    for (const f of files) errors.push(...checkPath(f));
  }
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const errors = lint(process.argv[2] ?? process.cwd());
  for (const e of errors) console.error(e);
  console.log(`lint-names: ${errors.length === 0 ? 'ok' : errors.length + ' problem(s)'}`);
  process.exit(errors.length === 0 ? 0 : 1);
}
