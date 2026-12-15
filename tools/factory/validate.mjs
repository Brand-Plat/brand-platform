#!/usr/bin/env node
// Checks the software factory in factory/ (ADR-0046) against the Open Factory Spec 0.2.0 schemas, the spec's
// semantic rules (SPEC.md sections 2-5) and this repository's local-runtime rules (factory/schemas/x-local.schema.json).
//   node tools/factory/validate.mjs [--root <repository root>]
// Exit code 0 when the factory is valid, 1 with one line per problem otherwise.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { parseDocument } from 'yaml';

const SPEC = 'factory/schemas/0.2.0';
const SCHEMAS = ['common', 'factory', 'worker', 'automation', 'runner', 'webhook', 'scorer', 'benchmark-suite', 'benchmark-task'];
// SPEC.md section 2, plus the vendored schemas and this README
const LAYOUT = new Set(['factory.yaml', 'stages', 'workers', 'skills', 'automations', 'runners', 'webhooks', 'scorers', 'benchmarks', 'schemas', 'README.md']);
// hook formats this repository's runtime supports: each harness's own hook file, all calling tools/agent-guard
const HOOK_FORMATS = { 'claude-code': '.claude/settings.json', codex: '.codex/hooks.json', antigravity: '.agents/hooks.json' };
const RESERVED = new Set(['start', 'end', 'foreman']);
const BASE = 'https://factory.invalid/0.2.0/';

function compile(root) {
  // strictTypes is off because the spec's schemas put `required` in oneOf branches without a type, which is valid JSON
  // Schema; unknown keywords and formats stay errors
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictTypes: false, strictRequired: false, allowUnionTypes: true });
  // the schemas have no $id and refer to each other by file name, so each is registered under a base URI in one
  // directory and the relative references resolve there; nothing is fetched
  for (const name of SCHEMAS) ajv.addSchema(readJson(path.join(root, SPEC, `${name}.schema.json`)), `${BASE}${name}.schema.json`);
  ajv.addSchema(readJson(path.join(root, 'factory/schemas/x-local.schema.json')), `${BASE}x-local.schema.json`);
  return ajv;
}

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function rel(root, file) {
  return path.relative(root, file).split(path.sep).join('/');
}

// One YAML mapping; duplicate keys are an error (SPEC.md section 2). CRLF and CR become LF first.
function parseYaml(text, file, problems) {
  const doc = parseDocument(text.replace(/\r\n?/g, '\n'), { uniqueKeys: true, prettyErrors: false });
  for (const error of doc.errors) problems.push(`${file}: ${error.message.split('\n')[0]}`);
  if (doc.errors.length > 0) return null;
  const value = doc.toJS() ?? {};
  if (typeof value !== 'object' || Array.isArray(value)) {
    problems.push(`${file}: must be a single YAML mapping`);
    return null;
  }
  return value;
}

// YAML front matter between --- fences, then the Markdown body; the file must start with ---.
function parseFrontMatter(text, file, problems) {
  const normal = text.replace(/\r\n?/g, '\n');
  const match = /^---\n([\s\S]*?)\n?---(?:\n|$)([\s\S]*)$/.exec(normal);
  if (!match) {
    problems.push(`${file}: must start with --- front matter closed by ---`);
    return null;
  }
  const data = match[1].trim() === '' ? {} : parseYaml(match[1], file, problems);
  return data === null ? null : { data, body: match[2] };
}

function listDirs(dir) {
  return existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : [];
}

function listFiles(dir, extension) {
  return existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith(extension)).map((e) => e.name).sort() : [];
}

function checkSchema(ajv, id, value, file, problems) {
  const check = ajv.getSchema(`${BASE}${id}`);
  if (!check(value)) {
    for (const error of check.errors) problems.push(`${file}: ${error.instancePath || '/'} ${error.message}${error.params?.additionalProperty ? ` (${error.params.additionalProperty})` : ''}`);
  }
}

// Every x-local value, wherever it appears, against the $defs entry for that place.
function checkLocal(ajv, kind, value, file, where, problems) {
  if (value === undefined) return;
  checkSchema(ajv, `x-local.schema.json#/$defs/${kind}`, value, `${file} ${where} x-local`, problems);
}

function noSymlinks(dir, root, problems) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (lstatSync(full).isSymbolicLink()) problems.push(`${rel(root, full)}: symbolic links are not followed (SPEC.md section 2)`);
    else if (entry.isDirectory()) noSymlinks(full, root, problems);
  }
}

// The vendored spec files must match the SHA-256 table in their SOURCE.md, file for file.
function checkVendored(root, problems) {
  const source = path.join(root, SPEC, 'SOURCE.md');
  if (!existsSync(source)) {
    problems.push(`${SPEC}/SOURCE.md: missing; it records the SHA-256 of every vendored file`);
    return;
  }
  const recorded = new Map([...readFileSync(source, 'utf8').matchAll(/^\| `([^`]+)` \| `([0-9a-f]{64})` \|$/gm)].map((m) => [m[1], m[2]]));
  const present = readdirSync(path.join(root, SPEC)).filter((name) => name !== 'SOURCE.md');
  for (const name of present) {
    const actual = createHash('sha256').update(readFileSync(path.join(root, SPEC, name))).digest('hex');
    if (!recorded.has(name)) problems.push(`${SPEC}/${name}: not in SOURCE.md; vendored files are copied from the spec, never added`);
    else if (recorded.get(name) !== actual) problems.push(`${SPEC}/${name}: differs from the spec's file (SHA-256 in SOURCE.md); vendored files are never edited`);
  }
  for (const name of recorded.keys()) if (!present.includes(name)) problems.push(`${SPEC}/${name}: listed in SOURCE.md but missing`);
}

function loadFactory(root, ajv, problems) {
  const dir = path.join(root, 'factory');
  const file = 'factory/factory.yaml';
  if (!existsSync(path.join(dir, 'factory.yaml'))) {
    problems.push(`${file}: missing; a factory has exactly one factory.yaml at its root`);
    return null;
  }
  for (const entry of readdirSync(dir)) if (!LAYOUT.has(entry)) problems.push(`factory/${entry}: not part of the factory layout (SPEC.md section 2)`);
  noSymlinks(dir, root, problems);
  const factory = parseYaml(readFileSync(path.join(dir, 'factory.yaml'), 'utf8'), file, problems);
  if (factory) checkSchema(ajv, 'factory.schema.json', factory, file, problems);
  return factory;
}

function loadMarkdownResources(root, ajv, folder, fileName, schema, problems) {
  const out = new Map();
  for (const name of listDirs(path.join(root, 'factory', folder))) {
    const file = `factory/${folder}/${name}/${fileName}`;
    if (!existsSync(path.join(root, file))) {
      problems.push(`${file}: missing`);
      continue;
    }
    const parsed = parseFrontMatter(readFileSync(path.join(root, file), 'utf8'), file, problems);
    if (!parsed) continue;
    checkSchema(ajv, schema, parsed.data, file, problems);
    out.set(name, { ...parsed, file });
  }
  return out;
}

function loadRunners(root, ajv, problems) {
  const out = new Map();
  for (const name of listFiles(path.join(root, 'factory/runners'), '.yaml')) {
    const file = `factory/runners/${name}`;
    const data = parseYaml(readFileSync(path.join(root, file), 'utf8'), file, problems);
    if (!data) continue;
    checkSchema(ajv, 'runner.schema.json', data, file, problems);
    checkLocal(ajv, 'runner', data['x-local'], file, '/', problems);
    out.set(name.replace(/\.yaml$/, ''), data);
  }
  return out;
}

function edgeTargets(to) {
  if (typeof to === 'string') return [{ stage: to }];
  return Array.isArray(to) ? to : [];
}

// SPEC.md section 5.3 plus this repository's rules: every stage reachable, every list edge has a distinct outcome.
function checkBlueprint(ctx) {
  const { factory, workers, root, ajv, problems } = ctx;
  const blueprint = factory.blueprint;
  const file = 'factory/factory.yaml';
  if (!blueprint) {
    problems.push(`${file}: /blueprint is required; the blueprint is this repository's only pipeline (ADR-0046)`);
    return new Set();
  }
  const foreman = [...workers].find(([, w]) => w.data.workerRole === 'foreman')?.[0];
  if (blueprint.worker !== foreman) problems.push(`${file}: /blueprint/worker must be the foreman (${foreman ?? 'none'}), not ${blueprint.worker}`);
  const names = new Set();
  const used = new Set();
  const prompts = new Set();
  const walk = (scope, where) => {
    const stages = scope.stages ?? {};
    const siblings = new Set(Object.keys(stages));
    for (const target of edgeTargets(scope.start?.to)) {
      if (target.stage === 'end') problems.push(`${file}: ${where}/start/to must name a stage, not end`);
      else if (!siblings.has(target.stage)) problems.push(`${file}: ${where}/start/to names ${target.stage}, which is not a stage in this scope`);
    }
    const graph = new Map();
    for (const [name, stage] of Object.entries(stages)) {
      const at = `${where}/stages/${name}`;
      if (names.has(name)) problems.push(`${file}: ${at}: stage names must be unique across the blueprint`);
      if (RESERVED.has(name) || name.includes('/')) problems.push(`${file}: ${at}: stage name is reserved or contains /`);
      names.add(name);
      checkLocal(ajv, 'stage', stage['x-local'], file, at, problems);
      for (const [gate, value] of Object.entries(stage.gates ?? {})) checkLocal(ajv, 'gate', value['x-local'], file, `${at}/gates/${gate}`, problems);
      if (stage.worker) {
        used.add(stage.worker);
        if (!workers.has(stage.worker)) problems.push(`${file}: ${at}/worker: no worker factory/workers/${stage.worker}/worker.md`);
      }
      if (stage.prompt?.file) {
        const prompt = stage.prompt.file;
        const full = path.resolve(root, 'factory', prompt);
        if (prompt.includes('\\') || !full.startsWith(path.join(root, 'factory') + path.sep)) problems.push(`${file}: ${at}/prompt/file must be a forward-slash path inside factory/`);
        else if (!existsSync(full)) problems.push(`${file}: ${at}/prompt/file: factory/${prompt} does not exist`);
        prompts.add(prompt);
      }
      const edges = edgeTargets(stage.to);
      if (Array.isArray(stage.to)) {
        const outcomes = new Set();
        for (const [index, edge] of stage.to.entries()) {
          checkLocal(ajv, 'edge', edge['x-local'], file, `${at}/to/${index}`, problems);
          const outcome = edge['x-local']?.outcome;
          if (outcome === undefined) problems.push(`${file}: ${at}/to/${index}: a conditional edge needs x-local.outcome, so the runtime decides from a recorded outcome`);
          else if (outcomes.has(outcome)) problems.push(`${file}: ${at}/to/${index}: outcome ${outcome} appears twice`);
          outcomes.add(outcome);
        }
      }
      for (const edge of edges) {
        if (edge.stage !== 'end' && !siblings.has(edge.stage)) problems.push(`${file}: ${at}/to names ${edge.stage}, which is not a sibling stage or end`);
      }
      graph.set(name, edges.map((e) => e.stage));
      if (stage.stages) walk(stage, at);
    }
    // every stage reachable from start, and end reachable from start (SPEC.md section 5.3)
    const seen = new Set();
    const queue = edgeTargets(scope.start?.to).map((e) => e.stage);
    while (queue.length > 0) {
      const next = queue.shift();
      if (seen.has(next) || !graph.has(next)) continue;
      seen.add(next);
      queue.push(...graph.get(next));
    }
    if (![...seen].some((name) => graph.get(name).includes('end'))) problems.push(`${file}: ${where}: end is not reachable from start`);
    for (const name of siblings) if (!seen.has(name)) problems.push(`${file}: ${where}/stages/${name} is not reachable from start`);
  };
  walk(blueprint, '/blueprint');
  for (const prompt of listFiles(path.join(root, 'factory/stages'), '.md')) {
    if (!prompts.has(`stages/${prompt}`)) problems.push(`factory/stages/${prompt}: no stage uses this prompt`);
  }
  return used;
}

function checkWorkers(ctx, used, runners) {
  const { factory, workers, problems } = ctx;
  const foremen = [...workers].filter(([, w]) => w.data.workerRole === 'foreman');
  if (foremen.length !== 1) problems.push(`factory/workers: exactly one worker must have workerRole: foreman, found ${foremen.length}`);
  const defaultRunner = factory.workerDefaults?.runner;
  if (defaultRunner && !runners.has(defaultRunner)) problems.push(`factory/factory.yaml: /workerDefaults/runner: no factory/runners/${defaultRunner}.yaml`);
  for (const [name, worker] of workers) {
    if (worker.data.spawnableBy !== undefined && factory.blueprint) problems.push(`${worker.file}: spawnableBy must not be declared when a blueprint exists`);
    if (worker.data.runner && !runners.has(worker.data.runner)) problems.push(`${worker.file}: runner ${worker.data.runner} has no factory/runners/${worker.data.runner}.yaml`);
    if (worker.body.trim() === '') problems.push(`${worker.file}: the body is the worker's system prompt and must not be empty`);
    if (!used.has(name) && worker.data.workerRole !== 'foreman') problems.push(`${worker.file}: no blueprint stage uses this worker`);
  }
}

function checkScorers(ctx, scorers, stageNames) {
  const { problems } = ctx;
  const names = new Set();
  for (const [, scorer] of scorers) {
    const { data, file } = scorer;
    if (names.has(data.name)) problems.push(`${file}: scorer name ${data.name} is used twice`);
    names.add(data.name);
    const values = (data.labels ?? []).map((l) => l.value);
    if (new Set(values).size !== values.length) problems.push(`${file}: label values must be unique`);
    const scores = (data.labels ?? []).map((l) => l.score);
    if (!scores.some((s) => s >= data.passingScore) || !scores.some((s) => s < data.passingScore)) problems.push(`${file}: needs at least one passing and one failing label for passingScore ${data.passingScore}`);
    for (const stage of data.stages ?? []) if (!stageNames.has(stage)) problems.push(`${file}: stage ${stage} is not in the blueprint`);
    if (scorer.body.trim() === '') problems.push(`${file}: the body is the rubric and must not be empty`);
  }
}

function checkAutomations(ctx, automations, stageNames) {
  const { workers, problems } = ctx;
  for (const [, automation] of automations) {
    const { data, file } = automation;
    if (data.stage && !stageNames.has(data.stage)) problems.push(`${file}: stage ${data.stage} is not in the blueprint`);
    if (data.worker && !workers.has(data.worker)) problems.push(`${file}: worker ${data.worker} has no factory/workers/${data.worker}/worker.md`);
    if (automation.body.trim() === '') problems.push(`${file}: the body is the run prompt and must not be empty`);
  }
}

function checkHooks(ctx) {
  const { factory, root, problems } = ctx;
  for (const [index, hook] of (factory.hooks ?? []).entries()) {
    const at = `factory/factory.yaml: /hooks/${index}`;
    const expected = HOOK_FORMATS[hook.format];
    if (!expected) {
      problems.push(`${at}: format ${hook.format} is not supported; this runtime supports ${Object.keys(HOOK_FORMATS).join(', ')}`);
      continue;
    }
    if (`${hook.path}/${path.basename(expected)}` !== expected) problems.push(`${at}: format ${hook.format} reads ${expected}, so path must be ${path.dirname(expected)}`);
    else if (!existsSync(path.join(root, expected))) problems.push(`${at}: ${expected} does not exist`);
    if (hook.strict !== true) problems.push(`${at}: strict must be true, so a failing hook denies the action`);
  }
  const formats = new Set((factory.hooks ?? []).map((h) => h.format));
  for (const format of Object.keys(HOOK_FORMATS)) if (!formats.has(format)) problems.push(`factory/factory.yaml: /hooks has no ${format} source; every harness runs the agent guard`);
}

function checkLocalFactory(ctx) {
  const { factory, root, ajv, problems } = ctx;
  const local = factory['x-local'];
  checkLocal(ajv, 'factory', local, 'factory/factory.yaml', '/', problems);
  if (!local) {
    problems.push('factory/factory.yaml: /x-local is required by the local runtime');
    return;
  }
  for (const key of ['skills', 'backlog', 'gates', 'sensitivePaths']) {
    if (typeof local[key] === 'string' && !existsSync(path.join(root, local[key]))) problems.push(`factory/factory.yaml: /x-local/${key}: ${local[key]} does not exist`);
  }
  const ignore = existsSync(path.join(root, '.gitignore')) ? readFileSync(path.join(root, '.gitignore'), 'utf8').split(/\r?\n/) : [];
  if (typeof local.runRecords === 'string' && !ignore.some((line) => line.replace(/^\/|\/$/g, '') === local.runRecords.replace(/\/$/, ''))) {
    problems.push(`factory/factory.yaml: /x-local/runRecords: ${local.runRecords} must be listed in .gitignore`);
  }
  const harness = factory.workerDefaults?.harness?.type;
  if (harness && local.harnesses && !local.harnesses[harness]) problems.push(`factory/factory.yaml: /workerDefaults/harness/type ${harness} has no entry in /x-local/harnesses`);
}

export function validate(root) {
  const problems = [];
  checkVendored(root, problems);
  if (problems.length > 0) return { problems, summary: null };
  const ajv = compile(root);
  const factory = loadFactory(root, ajv, problems);
  if (!factory) return { problems, summary: null };
  const workers = loadMarkdownResources(root, ajv, 'workers', 'worker.md', 'worker.schema.json', problems);
  const scorers = loadMarkdownResources(root, ajv, 'scorers', 'scorer.md', 'scorer.schema.json', problems);
  const automations = loadMarkdownResources(root, ajv, 'automations', 'automation.md', 'automation.schema.json', problems);
  const runners = loadRunners(root, ajv, problems);
  const ctx = { factory, workers, root, ajv, problems };
  const used = checkBlueprint(ctx);
  const stageNames = new Set();
  const collect = (scope) => {
    for (const [name, stage] of Object.entries(scope?.stages ?? {})) {
      stageNames.add(name);
      collect(stage);
    }
  };
  collect(factory.blueprint);
  checkWorkers(ctx, used, runners);
  checkScorers(ctx, scorers, stageNames);
  checkAutomations(ctx, automations, stageNames);
  checkHooks(ctx);
  checkLocalFactory(ctx);
  return { problems, summary: `${workers.size} workers, ${stageNames.size} stages, ${scorers.size} scorers, ${automations.size} automations, ${runners.size} runners` };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const flag = process.argv.indexOf('--root');
  const root = path.resolve(flag > -1 ? process.argv[flag + 1] : path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
  const { problems, summary } = validate(root);
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) {
    console.error(`${problems.length} factory problem(s)`);
    process.exit(1);
  }
  console.log(`factory OK: ${summary}`);
}
