#!/usr/bin/env node
// The factory's benchmark (factory/DECISIONS.md, FD-003): ten tasks merged by hand, replayed from the commit before
// their merge, so a change to the factory is measured on the same work, one change at a time.
//   pnpm factory:bench list                     the tasks, and whether each entry's commits are right
//   pnpm factory run <task> --bench <variant>   replays one task; it stops after verify and never pushes
//   pnpm factory:bench score <task> <variant>   correctness: verify's gates with the merge's own tests on the replay
//   pnpm factory:bench compare [--json]         by variant: replays, verified, correct, cost, agent time, returns
//   pnpm factory:bench text                     the agent-facing text by size, the largest first: what to test first
// Correctness is the human merge's own test files put on the replay's last commit, then verify's gates: a replay that
// passes its own tests but not the merge's did not do the task. Replays live in .factory/runs/.bench/<task>-<variant>,
// which pnpm factory:metrics leaves out, since a replay never merges.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { runMetrics } from './metrics.mjs';
import { run, shell, sleep } from './runtime/processes.mjs';
import { resolvePython } from './runtime/python.mjs';
import { verify } from './runtime/stages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const usd = (n) => `$${n.toFixed(2)}`;

/** A test file, by the repository's conventions: under a tests or __tests__ folder, *.test.*, or test_*.py. */
export const isTestFile = (file) => /(^|\/)(tests?|__tests__)\//.test(file) || /\.test\.[a-z]+$/.test(file) || /(^|\/)test_[^/]*\.py$/.test(file);

/** Whether the backlog at commit `ref` has task `id`: its own file, or a row of the one docs/product/tasks.yaml that commits from before factory/decisions/FD-013.md have. */
function backlogHas(git, ref, id) {
  const ok = (args) => {
    try {
      return git(args);
    } catch {
      return undefined;
    }
  };
  if (ok(['cat-file', '-e', `${ref}:docs/product/tasks`]) === undefined) return git(['show', `${ref}:docs/product/tasks.yaml`]).includes(`id: ${id}`);
  return (ok(['show', `${ref}:docs/product/tasks/${id}.yaml`]) ?? '').includes(`id: ${id}`);
}

/** The benchmark's entries, with what is wrong with each: [{ ...entry, problems: [] }]. `git(args)` returns stdout or throws. */
export function checkBenchmark(text, git) {
  const { tasks = [] } = parse(text) ?? {};
  const seen = new Set();
  return tasks.map((t) => {
    const problems = [];
    if (seen.has(t.id)) problems.push(`${t.id} is listed twice`);
    seen.add(t.id);
    for (const key of ['id', 'pr', 'merged', 'base', 'why']) if (t[key] === undefined || t[key] === '') problems.push(`${t.id ?? '?'}: ${key} is missing`);
    if (t.merged && t.base) {
      try {
        if (git(['rev-parse', `${t.merged}^1`]).trim() !== t.base) problems.push(`${t.id}: base is not the first parent of merged`);
        if (!new RegExp(`\\(#${t.pr}\\)$`).test(git(['log', '-1', '--format=%s', t.merged]).trim())) problems.push(`${t.id}: merged is not the squash merge of #${t.pr}`);
        if (!backlogHas(git, t.merged, t.id)) problems.push(`${t.id}: no task for it in the backlog at merged`);
      } catch (e) {
        problems.push(`${t.id}: ${String(e.message).split('\n')[0]}`);
      }
    }
    return { ...t, problems };
  });
}

/** The replays under a runs directory's .bench folder: [{ dir, record, scores, correctness }]. */
export function readReplays(runsDir) {
  const dir = path.join(runsDir, '.bench');
  if (!existsSync(dir)) return [];
  const read = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback);
  return readdirSync(dir)
    .filter((name) => !name.startsWith('.') && existsSync(path.join(dir, name, 'run.json')))
    .map((name) => {
      const at = path.join(dir, name);
      return { dir: at, record: read(path.join(at, 'run.json')), scores: read(path.join(at, 'scores.json'), []), correctness: read(path.join(at, 'correctness.json'), undefined) };
    });
}

const median = (xs) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

/**
 * The replays by variant: how many, how many reached verify's pass (`verified`), how many passed the merge's tests
 * (`correct`, of those scored), their cost, the cost per correct replay, the median agent time and the returns.
 */
export function compareReplays(replays) {
  const by = new Map();
  for (const r of replays) {
    const variant = r.record.bench?.variant ?? 'unknown';
    const m = runMetrics(r.record, r.scores);
    const row = by.get(variant) ?? { variant, replays: 0, verified: 0, scored: 0, correct: 0, costUsd: 0, returns: 0, agentMs: [], tasks: [] };
    row.replays += 1;
    row.verified += m.merged ? 1 : 0;
    row.scored += r.correctness ? 1 : 0;
    row.correct += r.correctness?.outcome === 'pass' ? 1 : 0;
    row.costUsd += m.costUsd;
    row.returns += m.returns;
    row.agentMs.push(m.agentMs);
    row.tasks.push(r.record.task);
    by.set(variant, row);
  }
  return [...by.values()].map((row) => ({ ...row, agentMs: median(row.agentMs), costPerCorrect: row.correct ? row.costUsd / row.correct : null, tasks: [...new Set(row.tasks)].sort() }));
}

export function formatComparison(rows) {
  if (!rows.length) return 'no replays yet: pnpm factory run <task> --bench <variant>, for a task in tools/factory/benchmark.yaml';
  const lines = ['variant | replays | verified | correct/scored | cost | cost per correct | median agent time | returns'];
  for (const r of rows) lines.push([r.variant, r.replays, r.verified, `${r.correct}/${r.scored}`, usd(r.costUsd), r.costPerCorrect === null ? 'n/a' : usd(r.costPerCorrect), `${Math.round(r.agentMs / 60000)}m`, r.returns].join(' | '));
  lines.push('', 'Compare variants that replayed the same tasks; a variant changes one thing.');
  return lines.join('\n');
}

/** The agent-facing text an agent may read, by size, the largest first: [{ file, bytes }]. */
export function agentText(root) {
  const files = [];
  const add = (rel) => existsSync(path.join(root, rel)) && files.push({ file: rel, bytes: statSync(path.join(root, rel)).size });
  for (const rel of ['AGENTS.md', 'CLAUDE.md']) add(rel);
  const walk = (rel) => {
    if (!existsSync(path.join(root, rel))) return;
    for (const e of readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const child = `${rel}/${e.name}`;
      if (e.isDirectory()) walk(child);
      else if (e.name.endsWith('.md')) add(child);
    }
  };
  for (const rel of ['.claude/skills', 'factory/stages', 'factory/workers']) walk(rel);
  return files.sort((a, b) => b.bytes - a.bytes);
}

/**
 * Scores a replay: puts the merge's test files on the replay's worktree, runs verify's gates, records the result in
 * correctness.json, and puts the worktree back as it was. `sys` runs commands, as in runtime/stages.mjs.
 */
export async function scoreReplay(sys, { dir, recordDir, entry, python }) {
  const git = async (args) => {
    const out = await sys.run('git', args, { cwd: dir });
    if (out.code !== 0) throw new Error(`git ${args.join(' ')}: ${out.stderr.trim()}`);
    return out.stdout;
  };
  if ((await git(['status', '--porcelain'])).trim()) throw new Error(`the replay's worktree ${dir} has uncommitted changes; score a replay that ended`);
  const tests = (await git(['diff', '--name-only', '--diff-filter=AM', entry.base, entry.merged])).split(/\r?\n/).filter(Boolean).filter(isTestFile);
  const sha = (await git(['rev-parse', 'HEAD'])).trim();
  const scratch = path.join(recordDir, 'score');
  mkdirSync(scratch, { recursive: true });
  try {
    for (const file of tests) {
      mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      writeFileSync(path.join(dir, file), await git(['show', `${entry.merged}:${file}`]));
    }
    const result = await verify(sys, { cwd: dir, recordDir: scratch, python });
    const correctness = { sha, tests, outcome: result.outcome === 'pass' ? 'pass' : result.outcome, reason: result.reason ?? null, at: new Date().toISOString() };
    writeFileSync(path.join(recordDir, 'correctness.json'), `${JSON.stringify(correctness, null, 2)}\n`);
    return correctness;
  } finally {
    const tracked = new Set((await git(['ls-files'])).split(/\r?\n/));
    for (const file of tests) {
      if (tracked.has(file)) await git(['checkout', 'HEAD', '--', file]);
      else rmSync(path.join(dir, file), { force: true });
    }
  }
}

async function main([command, ...args]) {
  const runsDir = path.join(mainCheckout(), parse(readFileSync(path.join(ROOT, 'factory/factory.yaml'), 'utf8'))['x-local'].runRecords);
  const benchmark = readFileSync(path.join(ROOT, 'tools/factory/benchmark.yaml'), 'utf8');
  if (command === 'list') {
    const git = (a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const entries = checkBenchmark(benchmark, git);
    for (const e of entries) console.log(`${e.id} #${e.pr} base ${String(e.base).slice(0, 10)}: ${e.why}${e.problems.length ? `\n  ${e.problems.join('\n  ')}` : ''}`);
    return entries.some((e) => e.problems.length) ? 1 : 0;
  }
  if (command === 'compare') {
    const rows = compareReplays(readReplays(runsDir));
    console.log(args.includes('--json') ? JSON.stringify(rows, null, 2) : formatComparison(rows));
    return 0;
  }
  if (command === 'text') {
    const files = agentText(ROOT);
    const total = files.reduce((s, f) => s + f.bytes, 0);
    console.log(`${files.length} files, ${Math.round(total / 1024)} KB of agent-facing text; test the largest first (a variant without it):`);
    for (const f of files.slice(0, 20)) console.log(`${String(Math.round(f.bytes / 1024)).padStart(4)} KB  ${f.file}`);
    return 0;
  }
  if (command === 'score') {
    const [taskId, variant] = args;
    const entry = parse(benchmark).tasks.find((t) => t.id === taskId);
    if (!entry || !variant) throw new Error('usage: pnpm factory:bench score <task> <variant>, for a task in tools/factory/benchmark.yaml');
    const recordDir = path.join(runsDir, '.bench', `${taskId}-${variant}`);
    const runner = parse(readFileSync(path.join(ROOT, 'factory/runners/local-windows.yaml'), 'utf8'));
    const dir = path.resolve(mainCheckout(), runner['x-local'].worktreeRoot, `bench-${taskId.toLowerCase()}-${variant}`);
    if (!existsSync(dir)) throw new Error(`no replay worktree at ${dir}: run pnpm factory run ${taskId} --bench ${variant} first`);
    const python = await resolvePython(run, [dir, mainCheckout()]);
    const result = await scoreReplay({ run, shell, sleep }, { dir, recordDir, entry, python });
    console.log(`${taskId} ${variant}: ${result.outcome}${result.reason ? ` (${result.reason})` : ''} with ${result.tests.length} test files from #${entry.pr}`);
    return result.outcome === 'pass' ? 0 : 1;
  }
  throw new Error('usage: pnpm factory:bench list|compare [--json]|text|score <task> <variant>');
}

function mainCheckout() {
  const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim();
  return path.dirname(common);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      console.error(`bench: ${e.message}`);
      process.exit(1);
    },
  );
}
