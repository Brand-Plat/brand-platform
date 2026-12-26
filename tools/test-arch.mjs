#!/usr/bin/env node
// Architecture tests (T0-011, gate G-015): the module and layer rules of docs/architecture/ARCHITECTURE.md and
// docs/testing/TEST_INFRASTRUCTURE.md, decided from the import graph so no reviewer has to read for them.
//
//   pnpm test:arch [--root DIR]
//
// Rules, over every .ts, .tsx, .mts and .cts file under apps/ and packages/:
//   domain-purity   domain code (apps/server/src/modules/<m>/domain/, packages/domain-et/) imports no framework,
//                   database, network or file-system package;
//   deep-import     a module imports another module only through its facade, modules/<other>/index.ts;
//   upward-import   domain imports nothing from its module's infra/ or http/, infra imports nothing from http/, and
//                   no package imports from apps/;
//   frontend        an app other than apps/server imports neither apps/server nor a server-only package;
//   unknown-module  every folder under apps/server/src/modules/ is a module in ARCHITECTURE.md's Modules table;
//   vat-outside     VAT is computed only in packages/domain-et: no function, method or variable named for VAT is
//                   declared anywhere else (a type or an import of domain-et's functions is fine; so is an API
//                   operation of packages/contracts, `const listVatRates = operation({ ... })`, which computes nothing).
// It uses the TypeScript compiler the workspace already has. Exit status 1 lists every violation.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const SOURCE = /\.(?:ts|tsx|mts|cts)$/;
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'coverage', 'generated', '.turbo']);

export const FRAMEWORKS = [
  'fastify', '@fastify', '@nestjs', 'kysely', 'pg', 'postgres', 'ioredis', 'redis', 'bullmq', 'next', 'react',
  'react-dom', 'express', 'axios', 'undici', '@opentelemetry', 'pino',
];
const NODE_IO = /^(?:node:)?(?:fs|fs\/promises|net|http|https|http2|dgram|child_process|cluster|worker_threads|dns|tls)$/;
// workspace packages only the server may import (ADR-0050: the storefront is presentation only)
export const SERVER_ONLY = ['packages/db', 'packages/domain-et', 'packages/fiscal'];
const CONTRACTS = 'packages/contracts/';
const VAT_NAME = /(?:^|[^a-z])vat|Vat|VAT/;

const posix = (p) => p.split(path.sep).join('/');

function sourceFiles(root) {
  const files = [];
  const walk = (rel) => {
    for (const entry of readdirSync(path.join(root, rel), { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) walk(`${rel}/${entry.name}`);
      } else if (SOURCE.test(entry.name) && !entry.name.endsWith('.d.ts')) files.push(`${rel}/${entry.name}`);
    }
  };
  for (const top of ['apps', 'packages']) if (existsSync(path.join(root, top))) walk(top);
  return files.sort();
}

function workspacePackages(root) {
  const names = {};
  for (const top of ['apps', 'packages']) {
    if (!existsSync(path.join(root, top))) continue;
    for (const dir of readdirSync(path.join(root, top))) {
      const manifest = path.join(root, top, dir, 'package.json');
      if (existsSync(manifest)) names[JSON.parse(readFileSync(manifest, 'utf8')).name] = `${top}/${dir}`;
    }
  }
  return names;
}

/** The modules named in ARCHITECTURE.md's Modules table. */
export function listedModules(architectureText) {
  const at = architectureText.indexOf('## Modules');
  if (at < 0) return new Set();
  const table = architectureText.slice(at).split(/\n## /)[0];
  return new Set([...table.matchAll(/^\| ([a-z][a-z0-9-]*) \|/gm)].map((m) => m[1]).filter((m) => m !== 'module'));
}

/** Import specifiers and VAT-named declarations of one file. */
export function scan(text, file) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const imports = [];
  const vat = [];
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const typeOnly = node.isTypeOnly || (ts.isImportDeclaration(node) && node.importClause?.isTypeOnly);
      imports.push({ spec: node.moduleSpecifier.text, typeOnly: Boolean(typeOnly) });
    } else if (ts.isCallExpression(node) && node.arguments.length === 1 && ts.isStringLiteral(node.arguments[0])) {
      const callee = node.expression;
      if (callee.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(callee) && callee.text === 'require')) imports.push({ spec: node.arguments[0].text, typeOnly: false });
    }
    const named = (n) => n.name && ts.isIdentifier(n.name) && VAT_NAME.test(n.name.text);
    if ((ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isVariableDeclaration(node) || ts.isPropertyDeclaration(node)) && named(node) && !(file.startsWith(CONTRACTS) && isOperation(node))) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart());
      vat.push({ name: node.name.text, line: line + 1 });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { imports, vat };
}

// `const name = operation({ ... })` at the top level of a file describes an API operation (docs/api/contracts/)
function isOperation(node) {
  const call = node.initializer;
  return ts.isVariableDeclaration(node) && ts.isSourceFile(node.parent.parent.parent) && call !== undefined && ts.isCallExpression(call)
    && ts.isIdentifier(call.expression) && call.expression.text === 'operation'
    && call.arguments.length === 1 && ts.isObjectLiteralExpression(call.arguments[0]);
}

function target(file, spec, packages) {
  if (spec.startsWith('.')) return posix(path.posix.normalize(path.posix.join(path.posix.dirname(file), spec)));
  const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
  const dir = packages[name];
  return dir ? `${dir}${spec.slice(name.length)}` : undefined;
}

const MODULE = /^apps\/server\/src\/modules\/([^/]+)(?:\/(.*))?$/;
const isFacade = (rest) => rest === undefined || rest === '' || /^index(?:\.[cm]?tsx?)?$/.test(rest);
const layerOf = (rest = '') => rest.split('/')[0];

/** Every violation in a repository: ['rule file: what']. */
export function check(root) {
  const packages = workspacePackages(root);
  const architecture = path.join(root, 'docs/architecture/ARCHITECTURE.md');
  const modules = existsSync(architecture) ? listedModules(readFileSync(architecture, 'utf8')) : new Set();
  const problems = [];
  const moduleRoot = path.join(root, 'apps/server/src/modules');
  if (existsSync(moduleRoot)) {
    for (const entry of readdirSync(moduleRoot, { withFileTypes: true })) {
      if (entry.isDirectory() && !modules.has(entry.name)) problems.push(`unknown-module apps/server/src/modules/${entry.name}: not a module in docs/architecture/ARCHITECTURE.md`);
    }
  }
  for (const file of sourceFiles(root)) {
    const { imports, vat } = scan(readFileSync(path.join(root, file), 'utf8'), file);
    const own = MODULE.exec(file);
    const domain = (own && layerOf(own[2]) === 'domain') || file.startsWith('packages/domain-et/');
    const app = file.startsWith('apps/') ? file.split('/').slice(0, 2).join('/') : undefined;
    for (const { spec, typeOnly } of imports) {
      const bare = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
      if (domain && !typeOnly && (FRAMEWORKS.some((f) => bare === f || bare.startsWith(`${f}/`)) || NODE_IO.test(spec))) problems.push(`domain-purity ${file}: imports ${spec}`);
      const to = target(file, spec, packages);
      if (!to) continue;
      const theirs = MODULE.exec(to);
      if (own && theirs && theirs[1] !== own[1] && !isFacade(theirs[2])) problems.push(`deep-import ${file}: imports ${spec}, inside module ${theirs[1]}; use its index.ts`);
      if (own && theirs && theirs[1] === own[1]) {
        const from = layerOf(own[2]);
        const into = layerOf(theirs[2]);
        if ((from === 'domain' && ['infra', 'http'].includes(into)) || (from === 'infra' && into === 'http')) problems.push(`upward-import ${file}: ${from} imports ${into} (${spec})`);
      }
      if (file.startsWith('packages/') && to.startsWith('apps/')) problems.push(`upward-import ${file}: a package imports an app (${spec})`);
      if (app && app !== 'apps/server' && (to.startsWith('apps/server') || SERVER_ONLY.some((p) => to === p || to.startsWith(`${p}/`)))) problems.push(`frontend ${file}: imports server code (${spec})`);
    }
    if (!file.startsWith('packages/domain-et/')) for (const v of vat) problems.push(`vat-outside ${file}:${v.line}: declares ${v.name}; VAT is computed only in packages/domain-et`);
  }
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--root');
  const root = at > 0 ? path.resolve(process.argv[at + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const problems = check(root);
  for (const p of problems) console.error(`ERROR ${p}`);
  console.log(problems.length ? `test:arch: ${problems.length} violation(s)` : 'test:arch: OK');
  process.exit(problems.length ? 1 : 0);
}
