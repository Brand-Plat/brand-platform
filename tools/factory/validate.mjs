#!/usr/bin/env node
// Checks the software factory in factory/ (factory/DECISIONS.md) against the Open Factory Spec 0.2.0 schemas, the spec's
// semantic rules (SPEC.md sections 2-5), the local-runtime keys (factory/schemas/x-local.schema.json) and the
// pipeline the founder requires (PIPELINE below).
//   node tools/factory/validate.mjs [--root <repository root>]
// Exit code 0 when the factory is valid, 1 with one line per problem otherwise.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { parseDocument } from 'yaml';

const SPEC = 'factory/schemas/0.2.0';
const BASE = 'https://factory.invalid/0.2.0/';
// every file the factory may hold (SPEC.md section 2, less what this runtime does not run)
// DECISIONS.md is this repository's record of the factory's decisions, kept beside the factory, not a spec file
const ALLOWED = [/^factory\.yaml$/, /^README\.md$/, /^DECISIONS\.md$/, /^stages\/[^/]+\.md$/, /^workers\/[^/]+\/worker\.md$/, /^automations\/[^/]+\/automation\.md$/, /^runners\/[^/]+\.yaml$/, /^scorers\/[^/]+\/scorer\.md$/, /^schemas\/0\.2\.0\/[^/]+$/, /^schemas\/x-local\.schema\.json$/];
// spec features this runtime cannot run; SPEC.md section 3 requires a runtime to reject what it cannot enforce
const UNSUPPORTED = [
  [/^webhooks\//, 'webhooks'],
  [/^benchmarks\//, 'benchmarks'],
  [/^skills\//, 'factory-level skills (skills live in x-local.skills)'],
  [/^workers\/[^/]+\/skills\//, 'worker-scoped skills'],
  // shared Factory components (spec commit 131a6e0): SPEC.md requires a runtime that cannot resolve a reference to say so
  [/^imports\//, 'shared Factory component imports'],
  [/(^|\/)@[^/]+\//, 'shared Factory component overrides'],
];
// hook formats this runtime supports: each harness's own hook file, all calling tools/agent-guard
const HOOK_FORMATS = { 'claude-code': '.claude/settings.json', codex: '.codex/hooks.json', antigravity: '.agents/hooks.json' };
// The pipeline the founder requires: the order a passing task takes, which stages the runtime's code runs, and
// which agent role does each judgement stage. Every failure returns to implement.
const PIPELINE = [
  { name: 'plan', role: 'spec' },
  { name: 'implement', role: 'implement' },
  { name: 'verify', deterministic: true },
  { name: 'audit-tests', role: 'verify' },
  { name: 'e2e', role: 'verify' },
  { name: 'review', role: 'review' },
  { name: 'publish', deterministic: true },
  { name: 'merge', deterministic: true },
  { name: 'handoff', deterministic: true },
];
const RETURNS_TO_IMPLEMENT = ['verify', 'publish', 'audit-tests', 'review', 'e2e', 'merge'];
// a command that needs a pull request, staged files or a placeholder cannot run in verify
const PLACEHOLDER = /\b(FILE|TITLE|NAME)\b|--staged|^\.github\//;

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function compile(root) {
  // strictTypes is off because the spec's schemas put `required` in oneOf branches without a type, which is valid JSON
  // Schema; unknown keywords and formats stay errors
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictTypes: false, strictRequired: false, allowUnionTypes: true });
  // the schemas have no $id and refer to each other by file name, so each is registered under a base URI in one
  // directory and the relative references resolve there; nothing is fetched. Every vendored schema is registered, since
  // the spec's schemas refer to one another (common to import, since commit 131a6e0)
  for (const file of readdirSync(path.join(root, SPEC)).filter((n) => n.endsWith('.schema.json')).sort()) ajv.addSchema(readJson(path.join(root, SPEC, file)), `${BASE}${file}`);
  ajv.addSchema(readJson(path.join(root, 'factory/schemas/x-local.schema.json')), `${BASE}x-local.schema.json`);
  return ajv;
}

function checkSchema(ajv, id, value, file, problems) {
  const check = ajv.getSchema(`${BASE}${id}`);
  if (!check(value)) {
    for (const error of check.errors) problems.push(`${file}: ${error.instancePath || '/'} ${error.message}${error.params?.additionalProperty ? ` (${error.params.additionalProperty})` : ''}`);
  }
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

// Front matter between two lines that are exactly ---, then the Markdown body; the file must start with ---.
function parseFrontMatter(text, file, problems) {
  const normal = text.replace(/\r\n?/g, '\n');
  const match = /^---\n(?:([\s\S]*?)\n)?---(?:\n([\s\S]*))?$/.exec(normal);
  if (!match) {
    problems.push(`${file}: must start with a --- line and close its front matter with a --- line`);
    return null;
  }
  const data = (match[1] ?? '').trim() === '' ? {} : parseYaml(match[1], file, problems);
  return data === null ? null : { data, body: match[2] ?? '' };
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

// Every file under factory/ must have a place in the layout; links are not followed (SPEC.md section 2).
function checkLayout(root, problems) {
  const walk = (dir, prefix) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix + entry.name;
      if (lstatSync(path.join(dir, entry.name)).isSymbolicLink()) problems.push(`factory/${rel}: symbolic links are not followed (SPEC.md section 2)`);
      else if (entry.isDirectory()) walk(path.join(dir, entry.name), `${rel}/`);
      else {
        const unsupported = UNSUPPORTED.find(([pattern]) => pattern.test(rel));
        if (unsupported) problems.push(`factory/${rel}: ${unsupported[1]} are not supported by this runtime (factory/DECISIONS.md)`);
        else if (!ALLOWED.some((pattern) => pattern.test(rel))) problems.push(`factory/${rel}: not part of the factory layout (SPEC.md section 2)`);
      }
    }
  };
  walk(path.join(root, 'factory'), '');
}

function listDirs(dir) {
  return existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : [];
}

function loadMarkdown(root, ajv, folder, fileName, schema, problems) {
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
    if (parsed.body.trim() === '') problems.push(`${file}: the body must not be empty: it is the prompt or the rubric`);
    out.set(name, { ...parsed, file });
  }
  return out;
}

function loadRunners(root, ajv, problems) {
  const out = new Map();
  const dir = path.join(root, 'factory/runners');
  for (const name of existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith('.yaml')).sort() : []) {
    const file = `factory/runners/${name}`;
    const data = parseYaml(readFileSync(path.join(root, file), 'utf8'), file, problems);
    if (!data) continue;
    checkSchema(ajv, 'runner.schema.json', data, file, problems);
    out.set(name.replace(/\.yaml$/, ''), { data, file });
  }
  return out;
}

// Every x- key, wherever it is: only x-local, only where x-local.schema.json defines it, and valid there.
function checkExtensions(ajv, value, file, kindAt, problems) {
  const walk = (node, pointer) => {
    if (Array.isArray(node)) node.forEach((item, index) => walk(item, `${pointer}/${index}`));
    else if (node && typeof node === 'object') {
      for (const [key, child] of Object.entries(node)) {
        if (!key.startsWith('x-')) walk(child, `${pointer}/${key}`);
        else if (key !== 'x-local') problems.push(`${file}: ${pointer || '/'}: ${key} is not used by this runtime; only x-local is`);
        else {
          const kind = kindAt(pointer);
          if (!kind) problems.push(`${file}: ${pointer || '/'}: x-local is not defined here (factory/schemas/x-local.schema.json)`);
          else checkSchema(ajv, `x-local.schema.json#/$defs/${kind}`, child, `${file} ${pointer || '/'} x-local`, problems);
        }
      }
    }
  };
  walk(value, '');
}

function factoryKind(pointer) {
  if (pointer === '') return 'factory';
  if (/^\/blueprint(\/stages\/[^/]+)+$/.test(pointer)) return 'stage';
  if (/^\/blueprint(\/stages\/[^/]+)+\/to\/\d+$/.test(pointer)) return 'edge';
  if (/^\/blueprint(\/stages\/[^/]+)+\/gates\/[^/]+$/.test(pointer)) return 'gate';
  return null;
}

function edgeTargets(to) {
  if (typeof to === 'string') return [{ stage: to }];
  return Array.isArray(to) ? to : [];
}

// SPEC.md section 5.3, plus: every stage reachable, every list edge a distinct outcome, every gate an x-local trigger.
function checkBlueprint(ctx) {
  const { factory, workers, root, problems } = ctx;
  const blueprint = factory.blueprint;
  const file = 'factory/factory.yaml';
  const stages = new Map();
  const used = new Set();
  const prompts = new Set();
  if (!blueprint) {
    problems.push(`${file}: /blueprint is required; the blueprint is this repository's only pipeline (factory/DECISIONS.md)`);
    return { stages, used };
  }
  const foreman = [...workers].find(([, w]) => w.data.workerRole === 'foreman')?.[0];
  if (blueprint.worker !== foreman) problems.push(`${file}: /blueprint/worker must be the foreman (${foreman ?? 'none'}), not ${blueprint.worker}`);
  // chain: the workers of the scopes above, root first; containment must be acyclic (SPEC.md section 5.3)
  const walk = (scope, where, chain) => {
    const own = scope.stages ?? {};
    const siblings = new Set(Object.keys(own));
    const nested = chain.length > 0;
    if (nested && scope.worker === foreman) problems.push(`${file}: ${where}: the foreman cannot staff a nested scope (SPEC.md section 5.3)`);
    else if (nested && chain.includes(scope.worker)) problems.push(`${file}: ${where}: worker ${scope.worker} already staffs a scope above; containment must be acyclic (SPEC.md section 5.3)`);
    for (const target of edgeTargets(scope.start?.to)) {
      if (target.stage === 'end') problems.push(`${file}: ${where}/start/to must name a stage, not end`);
      else if (!siblings.has(target.stage)) problems.push(`${file}: ${where}/start/to names ${target.stage}, which is not a stage in this scope`);
    }
    const graph = new Map();
    for (const [name, stage] of Object.entries(own)) {
      const at = `${where}/stages/${name}`;
      if (stages.has(name)) problems.push(`${file}: ${at}: stage names must be unique across the blueprint`);
      stages.set(name, stage);
      for (const [gate, value] of Object.entries(stage.gates ?? {})) {
        if (value['x-local'] === undefined) problems.push(`${file}: ${at}/gates/${gate}: a gate needs x-local.opensWhen, so the runtime decides when it opens`);
      }
      if (nested && !stage.stages && stage.worker === foreman) problems.push(`${file}: ${at}: the foreman cannot be staffed inside a nested scope (SPEC.md section 5.3)`);
      if (stage.worker) {
        used.add(stage.worker);
        if (!workers.has(stage.worker)) problems.push(`${file}: ${at}/worker: no worker factory/workers/${stage.worker}/worker.md`);
      }
      if (stage.prompt?.file) {
        const prompt = stage.prompt.file;
        const full = path.resolve(root, 'factory', prompt);
        if (prompt.includes('\\') || !full.startsWith(path.join(root, 'factory') + path.sep)) problems.push(`${file}: ${at}/prompt/file must be a forward-slash path inside factory/`);
        else if (!existsSync(full) || !statSync(full).isFile()) problems.push(`${file}: ${at}/prompt/file: factory/${prompt} is not a file`);
        prompts.add(path.relative(path.join(root, 'factory'), full).split(path.sep).join('/'));
      }
      if (Array.isArray(stage.to)) {
        const outcomes = new Set();
        for (const [index, edge] of stage.to.entries()) {
          const outcome = edge['x-local']?.outcome;
          if (outcome === undefined) problems.push(`${file}: ${at}/to/${index}: a conditional edge needs x-local.outcome, so the runtime decides from a recorded outcome`);
          else if (outcomes.has(outcome)) problems.push(`${file}: ${at}/to/${index}: outcome ${outcome} appears twice`);
          outcomes.add(outcome);
        }
      }
      const edges = edgeTargets(stage.to);
      for (const edge of edges) if (edge.stage !== 'end' && !siblings.has(edge.stage)) problems.push(`${file}: ${at}/to names ${edge.stage}, which is not a sibling stage or end`);
      graph.set(name, edges.map((e) => e.stage));
      if (stage.stages) walk(stage, at, [...chain, scope.worker]);
    }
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
  walk(blueprint, '/blueprint', []);
  const dir = path.join(root, 'factory/stages');
  for (const prompt of existsSync(dir) ? readdirSync(dir) : []) if (!prompts.has(`stages/${prompt}`)) problems.push(`factory/stages/${prompt}: no stage uses this prompt`);
  return { stages, used };
}

// The founder's pipeline: passing order, deterministic stages, failures back to implement, the founder's gates.
function checkPipeline(ctx, stages) {
  const { factory, workers, problems } = ctx;
  const file = 'factory/factory.yaml';
  const top = factory.blueprint.stages ?? {};
  const local = (name) => top[name]?.['x-local'] ?? {};
  const passPath = [];
  let next = edgeTargets(factory.blueprint.start?.to)[0]?.stage;
  while (next && next !== 'end' && !passPath.includes(next)) {
    passPath.push(next);
    const to = top[next]?.to;
    next = typeof to === 'string' ? to : edgeTargets(to).find((e) => e['x-local']?.outcome === 'pass')?.stage;
  }
  const expected = PIPELINE.map((s) => s.name);
  if (passPath.join(' > ') !== expected.join(' > ') || next !== 'end') problems.push(`${file}: /blueprint: a passing task must go ${expected.join(' > ')} > end, but goes ${passPath.join(' > ')} > ${next ?? 'nowhere'}`);
  for (const step of PIPELINE) {
    const stage = top[step.name];
    if (!stage) continue;
    if ((local(step.name).deterministic === true) !== Boolean(step.deterministic)) problems.push(`${file}: /blueprint/stages/${step.name}: x-local.deterministic must be ${Boolean(step.deterministic)}`);
    if (step.deterministic && (stage.stages || stage.extends || stage.worker !== factory.blueprint.worker)) problems.push(`${file}: /blueprint/stages/${step.name}: a deterministic stage is one leaf stage of the foreman, with no nested stages, extends or other worker, so no agent decides it`);
    if (step.role && workers.get(stage.worker)?.data.workerRole !== step.role) problems.push(`${file}: /blueprint/stages/${step.name}: its worker must have workerRole ${step.role}`);
  }
  for (const name of RETURNS_TO_IMPLEMENT) {
    if (top[name] && !edgeTargets(top[name].to).some((e) => e['x-local']?.outcome === 'fail' && e.stage === 'implement')) problems.push(`${file}: /blueprint/stages/${name}: a failure must return to implement`);
  }
  for (const [name, stage] of stages) {
    for (const edge of edgeTargets(stage.to)) {
      const outcome = edge['x-local']?.outcome;
      if (outcome === 'fail' && edge.stage !== 'implement') problems.push(`${file}: /blueprint/stages/${name}: a fail edge must go to implement, not ${edge.stage}`);
      const founderGate = Object.values(stage.gates ?? {}).some((g) => g['x-local']?.opensWhen?.includes('codeowners'));
      if (outcome === 'revise' && !founderGate) problems.push(`${file}: /blueprint/stages/${name}: only a stage with a founder gate may have a revise edge`);
      else if (outcome === 'revise' && !(edge.stage === 'implement' || (edge.stage === name && name === 'plan'))) problems.push(`${file}: /blueprint/stages/${name}: a revise edge must go to implement${name === 'plan' ? ' or back to plan' : ''}, not ${edge.stage}`);
    }
  }
  if (!local('verify').gates) problems.push(`${file}: /blueprint/stages/verify: x-local.gates must select the gates it runs`);
  // the review tiers (founder decision, 2026-12-17): a quick test audit and the final model for the review, which
  // runs only on a deep change (founder decision, 2026-12-18)
  for (const [stage, tier] of [['audit-tests', 'quick'], ['review', 'final']]) {
    if (local(stage).model !== tier) problems.push(`${file}: /blueprint/stages/${stage}: x-local.model must be ${tier}`);
    const worker = top[stage]?.worker;
    const type = workers.get(worker)?.data.harness?.type ?? factory.workerDefaults?.harness?.type;
    if (type && type !== 'claude-code') problems.push(`${file}: /blueprint/stages/${stage}: its worker ${worker} runs on ${type}, but a tiered stage runs on Claude Code`);
  }
  if (local('review').onlyWhenDeep !== true) problems.push(`${file}: /blueprint/stages/review: x-local.onlyWhenDeep must be true: only a deep change is reviewed (factory/DECISIONS.md, FD-001 item 8)`);
  if (local('e2e').requiresApp !== true) problems.push(`${file}: /blueprint/stages/e2e: x-local.requiresApp must be true`);
  const gate = (stage, name, opens, paths) => {
    const value = top[stage]?.gates?.[name]?.['x-local'];
    if (!value || !opens.every((o) => value.opensWhen?.includes(o)) || value.paths !== paths) problems.push(`${file}: /blueprint/stages/${stage}: needs gate ${name} opening on ${opens.join(' and ')} for ${paths} paths`);
  };
  gate('plan', 'founder_plan', ['codeowners', 'openQuestions'], 'planned');
  gate('merge', 'founder_merge', ['codeowners'], 'changed');
}

// verify runs real commands: the selection is not empty and needs no pull request, staged files or placeholder.
function checkVerifyGates(ctx) {
  const { factory, root, problems } = ctx;
  const select = factory.blueprint?.stages?.verify?.['x-local']?.gates;
  const catalogue = factory['x-local']?.gates;
  if (!select || typeof catalogue !== 'string' || !existsSync(path.join(root, catalogue))) return;
  const gates = parseYaml(readFileSync(path.join(root, catalogue), 'utf8'), catalogue, problems)?.gates ?? [];
  const chosen = gates.filter((g) => (g.when ?? []).includes(select.when) && g.status === select.status && (select.ciJobs ?? []).includes(g.ci_job));
  if (chosen.length === 0) problems.push(`factory/factory.yaml: /blueprint/stages/verify: x-local.gates selects no gate from ${catalogue}`);
  for (const g of chosen) if (PLACEHOLDER.test(g.command)) problems.push(`factory/factory.yaml: /blueprint/stages/verify: gate ${g.id} (${g.command}) cannot run before a pull request exists; it belongs to a CI job verify does not select`);
}

function checkHookList(ctx, hooks, where) {
  const { factory, root, problems } = ctx;
  const attached = new Set((factory.repositories ?? []).map((r) => `${r.owner}/${r.name}`));
  for (const [index, hook] of (hooks ?? []).entries()) {
    const at = `${where}/hooks/${index}`;
    const expected = HOOK_FORMATS[hook.format];
    if (!expected) {
      problems.push(`${at}: format ${hook.format} is not supported; this runtime supports ${Object.keys(HOOK_FORMATS).join(', ')}`);
      continue;
    }
    if (!hook.repository || !attached.has(`${hook.repository.owner}/${hook.repository.name}`)) problems.push(`${at}: repository must name an attached repository, so path is inside it`);
    if (`${hook.path}/${path.basename(expected)}` !== expected) problems.push(`${at}: format ${hook.format} reads ${expected}, so path must be ${path.dirname(expected)}`);
    else if (!existsSync(path.join(root, expected))) problems.push(`${at}: ${expected} does not exist`);
    if (hook.strict !== true) problems.push(`${at}: strict must be true, so a failing hook denies the action`);
  }
}

function checkRepositories(ctx) {
  const { factory, workers, problems } = ctx;
  const forges = factory.codeForges ?? [];
  const attached = new Set((factory.repositories ?? []).map((r) => `${r.owner}/${r.name}`));
  for (const [index, repo] of (factory.repositories ?? []).entries()) {
    if (forges.length > 1 && !repo.codeForge) problems.push(`factory/factory.yaml: /repositories/${index}: codeForge is required when codeForges has more than one entry`);
    if (repo.codeForge && !forges.includes(repo.codeForge)) problems.push(`factory/factory.yaml: /repositories/${index}: codeForge ${repo.codeForge} is not in codeForges`);
  }
  const required = [['factory/factory.yaml /workerDefaults', factory.workerDefaults?.requiredRepos], ...[...workers.values()].map((w) => [w.file, w.data.requiredRepos])];
  for (const [where, repos] of required) for (const repo of repos ?? []) if (!attached.has(`${repo.owner}/${repo.name}`)) problems.push(`${where}: requiredRepos names ${repo.owner}/${repo.name}, which is not an attached repository`);
}

function checkWorkers(ctx, used, runners) {
  const { factory, workers, problems } = ctx;
  const foremen = [...workers].filter(([, w]) => w.data.workerRole === 'foreman');
  if (foremen.length !== 1) problems.push(`factory/workers: exactly one worker must have workerRole: foreman, found ${foremen.length}`);
  const harnesses = factory['x-local']?.harnesses ?? {};
  const defaultRunner = factory.workerDefaults?.runner;
  if (defaultRunner && !runners.has(defaultRunner)) problems.push(`factory/factory.yaml: /workerDefaults/runner: no factory/runners/${defaultRunner}.yaml`);
  const defaultHarness = factory.workerDefaults?.harness?.type;
  if (defaultHarness && !harnesses[defaultHarness]) problems.push(`factory/factory.yaml: /workerDefaults/harness/type ${defaultHarness} has no entry in /x-local/harnesses`);
  if (factory.extends !== undefined) problems.push('factory/factory.yaml: /extends: shared Factory components are not supported by this runtime, which cannot resolve them (SPEC.md, Hosting your own shared Factory components)');
  checkHookList(ctx, factory.workerDefaults?.hooks, 'factory/factory.yaml: /workerDefaults');
  for (const [name, worker] of workers) {
    if (worker.data.extends !== undefined) problems.push(`${worker.file}: extends is not supported by this runtime, which cannot resolve shared components (SPEC.md section 4.1)`);
    if (worker.data.spawnableBy !== undefined && factory.blueprint) problems.push(`${worker.file}: spawnableBy must not be declared when a blueprint exists`);
    if (worker.data.runner && !runners.has(worker.data.runner)) problems.push(`${worker.file}: runner ${worker.data.runner} has no factory/runners/${worker.data.runner}.yaml`);
    if (worker.data.harness?.type && !harnesses[worker.data.harness.type]) problems.push(`${worker.file}: harness ${worker.data.harness.type} has no entry in factory.yaml /x-local/harnesses`);
    checkHookList(ctx, worker.data.hooks, worker.file);
    if (!used.has(name) && worker.data.workerRole !== 'foreman') problems.push(`${worker.file}: no blueprint stage uses this worker`);
  }
}

function checkScorers(ctx, scorers, stages) {
  const { workers, problems } = ctx;
  const names = new Set();
  for (const { data, file } of scorers.values()) {
    if (names.has(data.name)) problems.push(`${file}: scorer name ${data.name} is used twice`);
    names.add(data.name);
    const labels = data.labels ?? [];
    if (new Set(labels.map((l) => l.value)).size !== labels.length) problems.push(`${file}: label values must be unique`);
    if (!labels.some((l) => l.score >= data.passingScore) || !labels.some((l) => l.score < data.passingScore)) problems.push(`${file}: needs at least one passing and one failing label for passingScore ${data.passingScore}`);
    for (const stage of data.stages ?? []) if (!stages.has(stage)) problems.push(`${file}: stage ${stage} is not in the blueprint`);
    for (const worker of data.workers ?? []) if (!workers.has(worker)) problems.push(`${file}: worker ${worker} has no factory/workers/${worker}/worker.md`);
  }
}

function checkAutomations(ctx, automations, stages) {
  const { workers, problems } = ctx;
  for (const { data, file } of automations.values()) {
    if (data.stage && !stages.has(data.stage)) problems.push(`${file}: stage ${data.stage} is not in the blueprint`);
    if (data.worker && !workers.has(data.worker)) problems.push(`${file}: worker ${data.worker} has no factory/workers/${data.worker}/worker.md`);
    const unnamed = (data.triggers ?? []).filter((t) => t.schedule && !t.schedule.name).length;
    if (unnamed > 1) problems.push(`${file}: at most one schedule may omit name`);
  }
}

function checkLocalFactory(ctx) {
  const { factory, root, problems } = ctx;
  const local = factory['x-local'];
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
  const formats = new Set((factory.hooks ?? []).map((h) => h.format));
  for (const format of Object.keys(HOOK_FORMATS)) if (!formats.has(format)) problems.push(`factory/factory.yaml: /hooks has no ${format} source; every harness runs the agent guard`);
}

export function validate(root) {
  const problems = [];
  checkVendored(root, problems);
  if (problems.length > 0) return { problems, summary: null };
  if (!existsSync(path.join(root, 'factory/factory.yaml'))) return { problems: ['factory/factory.yaml: missing; a factory has exactly one factory.yaml at its root'], summary: null };
  checkLayout(root, problems);
  let ajv;
  try {
    ajv = compile(root);
  } catch (error) {
    problems.push(`${SPEC}: the schemas cannot be loaded: ${error.message.split('\n')[0]}`);
    return { problems, summary: null };
  }
  const factory = parseYaml(readFileSync(path.join(root, 'factory/factory.yaml'), 'utf8'), 'factory/factory.yaml', problems);
  if (!factory) return { problems, summary: null };
  checkSchema(ajv, 'factory.schema.json', factory, 'factory/factory.yaml', problems);
  checkExtensions(ajv, factory, 'factory/factory.yaml', factoryKind, problems);
  const workers = loadMarkdown(root, ajv, 'workers', 'worker.md', 'worker.schema.json', problems);
  const scorers = loadMarkdown(root, ajv, 'scorers', 'scorer.md', 'scorer.schema.json', problems);
  const automations = loadMarkdown(root, ajv, 'automations', 'automation.md', 'automation.schema.json', problems);
  const runners = loadRunners(root, ajv, problems);
  for (const { data, file } of [...workers.values(), ...scorers.values(), ...automations.values()]) checkExtensions(ajv, data, file, () => null, problems);
  for (const { data, file } of runners.values()) checkExtensions(ajv, data, file, (pointer) => (pointer === '' ? 'runner' : null), problems);
  const ctx = { factory, workers, root, problems };
  const { stages, used } = checkBlueprint(ctx);
  if (factory.blueprint) checkPipeline(ctx, stages);
  checkVerifyGates(ctx);
  checkHookList(ctx, factory.hooks, 'factory/factory.yaml: ');
  checkRepositories(ctx);
  checkWorkers(ctx, used, runners);
  checkScorers(ctx, scorers, stages);
  checkAutomations(ctx, automations, stages);
  checkLocalFactory(ctx);
  return { problems, summary: `${workers.size} workers, ${stages.size} stages, ${scorers.size} scorers, ${automations.size} automations, ${runners.size} runners` };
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
