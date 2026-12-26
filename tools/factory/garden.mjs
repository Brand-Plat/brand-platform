#!/usr/bin/env node
// Weekly gardening (factory/DECISIONS.md FD-004): turn agent-facing prose into checks and prune what no agent uses.
//   pnpm factory:garden report [--days 30] [--json]   what agents read and loaded, and the prose by size; no agent runs
//   pnpm factory:garden run [--days 30]               the report, then one Claude Code session that turns rules into
//                                                     checks and prunes prose, on its own branch; pushes a draft PR
// Usage comes from the factory's own Claude Code transcripts (~/.claude/projects/<worktree>/*.jsonl), so the report
// shows what agents really opened, not what the prompts told them to. The session never merges: the founder decides.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { launchedEnv } from '../agent-guard/agent-mark.mjs';
import { driftIn, evalsNeeded, RECORD, tree } from '../skill-evals.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DAY = 86_400_000;
const mainCheckout = (root) => path.dirname(path.resolve(root, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).trim()));

/** The agent-facing prose: always-on files, stage and worker prompts, skills and the reading routes. */
export function proseFiles(root) {
  const out = [];
  const add = (rel) => existsSync(path.join(root, rel)) && out.push({ path: rel, bytes: statSync(path.join(root, rel)).size });
  for (const f of ['AGENTS.md', 'CLAUDE.md', 'REVIEW.md', 'docs/process/context-routing-manifest.yaml']) add(f);
  for (const f of readdirSync(path.join(root, 'factory/stages'))) add(`factory/stages/${f}`);
  for (const w of readdirSync(path.join(root, 'factory/workers'))) add(`factory/workers/${w}/worker.md`);
  const skills = path.join(root, '.claude/skills');
  for (const s of existsSync(skills) ? readdirSync(skills) : []) add(`.claude/skills/${s}/SKILL.md`);
  return out.sort((a, b) => b.bytes - a.bytes);
}

/**
 * What one transcript's lines show an agent used: skills loaded with the Skill tool, and files it read, as paths
 * relative to the worktree the session ran in (reads outside it are left out).
 */
export function usageOf(lines, worktree) {
  const skills = new Map();
  const reads = new Map();
  const base = worktree.replace(/\\/g, '/').replace(/\/$/, '').toLowerCase();
  const bump = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
  for (const line of lines) {
    if (!line.includes('"tool_use"')) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    for (const part of entry?.message?.content ?? []) {
      if (part?.type !== 'tool_use') continue;
      if (part.name === 'Skill' && typeof part.input?.skill === 'string') bump(skills, part.input.skill);
      if (part.name === 'Read' && typeof part.input?.file_path === 'string') {
        const file = part.input.file_path.replace(/\\/g, '/');
        if (file.toLowerCase().startsWith(`${base}/`)) bump(reads, file.slice(base.length + 1));
      }
    }
  }
  return { skills, reads };
}

/** Claude Code's folder name for a working directory: every character that is not a letter or digit becomes '-'. */
export const projectFolder = (dir) => dir.replace(/[^A-Za-z0-9]/g, '-');

/** A task's worktree is named by its id. Factory work (fd-), trigger evals, probes and replays are not factory runs (FD-004). */
const TASK_WORKTREE = /^(?!fd-)[a-z0-9]{1,2}-\d{3}$/;

/** The sessions of task worktrees, found by their transcript folders: a finished run's worktree is removed (T0-145). */
export function transcripts(projects, worktreeRoot, since) {
  if (!existsSync(projects)) return [];
  const prefix = projectFolder(`${worktreeRoot}${path.sep}`);
  const out = [];
  for (const folder of readdirSync(projects)) {
    const name = folder.slice(prefix.length);
    if (!folder.startsWith(prefix) || !TASK_WORKTREE.test(name)) continue;
    for (const f of readdirSync(path.join(projects, folder)).filter((f) => f.endsWith('.jsonl'))) {
      const file = path.join(projects, folder, f);
      if (statSync(file).mtimeMs >= since) out.push({ file, worktree: path.join(worktreeRoot, name) });
    }
  }
  return out;
}

/** Review and test-audit findings that cite a file and line, from run records newer than `since`. */
export function findingLines(text) {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /[\w./-]+\.\w+:\d+/.test(l) && !/^VERDICT:/.test(l))
    .map((l) => l.replace(/^[-*\d.)\s]+/, '').slice(0, 300));
}

/** The findings of every run since `since`, archived runs included: a finished run moves to .archive when its task runs again. */
export function findings(runsDir, since) {
  if (!existsSync(runsDir)) return [];
  const out = [];
  const archive = path.join(runsDir, '.archive');
  const current = readdirSync(runsDir).filter((n) => !n.startsWith('.'));
  const dirs = [...current.map((n) => path.join(runsDir, n)), ...(existsSync(archive) ? readdirSync(archive).map((n) => path.join(archive, n)) : [])];
  for (const dir of dirs) {
    const run = path.basename(dir);
    // a panel's file repeats its members' reports, so a finding counts once in a run (FD-016)
    const seen = new Set();
    for (const f of readdirSync(dir)) {
      if (!/^((review|audit-tests)(-\d+)?)\.md$/.test(f) || statSync(path.join(dir, f)).mtimeMs < since) continue;
      for (const line of findingLines(readFileSync(path.join(dir, f), 'utf8'))) if (!seen.has(line)) seen.add(line), out.push({ run, file: f, line });
    }
  }
  return out;
}

/** The gardening report: prose by size, what agents used of it, and the findings to look for repeats in. */
export function gardenReport({ prose, usage, findings: found, sessions, days, drift = [] }) {
  const skills = new Map();
  const reads = new Map();
  for (const u of usage) {
    for (const [k, n] of u.skills) skills.set(k, (skills.get(k) ?? 0) + n);
    for (const [k, n] of u.reads) reads.set(k, (reads.get(k) ?? 0) + n);
  }
  const skillName = (p) => /^\.claude\/skills\/([^/]+)\/SKILL\.md$/.exec(p)?.[1];
  const used = (p) => (sessions === 0 ? null : skillName(p) ? skills.get(skillName(p)) ?? 0 : reads.get(p) ?? 0);
  const rows = prose.map((f) => ({ ...f, used: used(f.path) }));
  return {
    days,
    sessions,
    totalBytes: rows.reduce((s, r) => s + r.bytes, 0),
    prose: rows,
    neverUsed: rows.filter((r) => r.used === 0 && skillName(r.path)).map((r) => r.path),
    findings: found,
    drift,
  };
}

export function reportText(r) {
  const lines = [`# Gardening report (last ${r.days} days, ${r.sessions} agent sessions)`, '', `Agent-facing prose: ${r.totalBytes} bytes in ${r.prose.length} files.`, ''];
  lines.push('| File | Bytes | Times used |', '|---|---:|---:|', ...r.prose.map((p) => `| \`${p.path}\` | ${p.bytes} | ${p.used ?? '?'} |`), '');
  lines.push(`## Skills no agent loaded (${r.neverUsed.length})`, '', ...(r.neverUsed.length ? r.neverUsed.map((p) => `- \`${p}\``) : [r.sessions === 0 ? 'No agent session was found, so use is unknown: cut nothing for being unused.' : 'None.']), '');
  lines.push(`## Review and test-audit findings (${r.findings.length})`, '', ...(r.findings.length ? r.findings.map((f) => `- ${f.run}/${f.file}: ${f.line}`) : ['None.']), '');
  const drift = r.drift ?? [];
  lines.push(`## Trigger cases main does no better on (${drift.length})`, '', ...(drift.length ? drift.map((id) => `- ${id}: reword the description its prompt should reach under the current model; never edit the case to match (FD-011)`) : ['None.']), '');
  return lines.join('\n');
}

const PROMPT = `You are gardening this repository's agent-facing instructions. The report below shows the prose agents are given, its size, how often agents really used each file, and the review findings from recent runs.

Leave the instructions smaller and better enforced than you found them:
- A rule a script can check becomes a check: a lint, test, type or gate in docs/testing/gates/, whose failure message says what to do instead. Prove it fails on a real violation, wire it into CI, then delete the prose it replaces. Never leave the prose beside the check.
- A finding that appears in two or more runs is a rule that is missing: encode it the same way.
- Delete text that restates code, a script or a check that already exists.
- A skill no agent loaded is a candidate to cut or merge into another. Cut it only if nothing else names it, and say so in the summary. Keep a security, privacy, money or migration rule until a check enforces it.
- Change only agent-facing prose, the checks you add and their tests. No platform code under apps/ or packages/.

Run the gates your change touches (pnpm run gate <id>) and python3 -I tools/check_docs.py. Commit with the repository's message format and the trailer "Task: FD-004". End with a short summary for the pull request: what became a check, what was cut, and why.`;

export const gardenPrompt = (report) => `${PROMPT}\n\n${reportText(report)}`;

function args(argv) {
  const at = argv.indexOf('--days');
  return { command: argv[0], days: at >= 0 ? Number(argv[at + 1]) : 30, json: argv.includes('--json') };
}

function collect(root, days) {
  const factory = parse(readFileSync(path.join(root, 'factory/factory.yaml'), 'utf8'));
  const runner = parse(readFileSync(path.join(root, 'factory/runners', `${factory.workerDefaults.runner}.yaml`), 'utf8'));
  const worktreeRoot = path.resolve(mainCheckout(root), runner['x-local'].worktreeRoot);
  const since = Date.now() - days * DAY;
  const list = transcripts(path.join(os.homedir(), '.claude', 'projects'), worktreeRoot, since);
  const usage = list.map(({ file, worktree }) => usageOf(readFileSync(file, 'utf8').split('\n'), worktree));
  const record = existsSync(path.join(root, RECORD)) ? JSON.parse(readFileSync(path.join(root, RECORD), 'utf8')) : null;
  return gardenReport({ prose: proseFiles(root), usage, findings: findings(path.join(mainCheckout(root), '.factory/runs'), since), sessions: list.length, days, drift: driftIn(record) });
}

/** Runs the trigger eval a gardening change needs and commits its record, so tools/skill-evals.mjs can judge the change (FD-008). */
export function recordSkillEvals(dir, base, git, exec = execFileSync) {
  if (!evalsNeeded(tree(dir, base), tree(dir, null)).cases.length) return false;
  exec('node', ['tools/run-skill-triggers.mjs', '--record', '--for-change', base], { cwd: dir, stdio: 'inherit' });
  git(dir, 'add', RECORD);
  git(dir, 'commit', '-q', '-m', 'chore(factory): record the trigger eval for this gardening change', '-m', 'Task: FD-008\nCo-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>');
  return true;
}

async function main() {
  const { command, days, json } = args(process.argv.slice(2));
  if (!['report', 'run'].includes(command) || !(days > 0)) throw new Error('usage: pnpm factory:garden report|run [--days 30] [--json]');
  const report = collect(ROOT, days);
  if (command === 'report') return void process.stdout.write(json ? `${JSON.stringify(report, null, 2)}\n` : `${reportText(report)}\n`);

  const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const branch = `chore/fd-004-garden-${date}`;
  const factory = parse(readFileSync(path.join(ROOT, 'factory/factory.yaml'), 'utf8'));
  const runner = parse(readFileSync(path.join(ROOT, 'factory/runners', `${factory.workerDefaults.runner}.yaml`), 'utf8'));
  const dir = path.resolve(mainCheckout(ROOT), runner['x-local'].worktreeRoot, `garden-${date}`);
  git(ROOT, 'fetch', '-q', 'origin', 'main');
  if (!existsSync(dir)) git(ROOT, 'worktree', 'add', '-q', '-b', branch, dir, 'origin/main');
  const base = git(dir, 'rev-parse', 'HEAD');
  const scratch = path.join(ROOT, '.factory', 'garden');
  mkdirSync(scratch, { recursive: true });
  writeFileSync(path.join(scratch, `${date}-report.md`), reportText(report));
  const out = execFileSync('claude', ['-p', '--output-format', 'text', '--model', 'claude-opus-5-6', '--permission-mode', 'acceptEdits', '--max-turns', '200'], {
    cwd: dir,
    env: launchedEnv(process.env),
    input: gardenPrompt(report),
    encoding: 'utf8',
    maxBuffer: 1 << 26,
    shell: process.platform === 'win32',
  });
  writeFileSync(path.join(scratch, `${date}-summary.md`), out);
  if (git(dir, 'rev-parse', 'HEAD') === base) return void console.log(`garden: no change; summary in ${path.join(scratch, `${date}-summary.md`)}`);
  recordSkillEvals(dir, base, git);
  git(dir, 'push', '-q', '-u', 'origin', branch);
  const title = 'chore(factory): weekly gardening of agent-facing instructions';
  const body = path.join(scratch, `${date}-pr-body.md`);
  writeFileSync(body, `${out.trim()}\n\nTask: FD-004\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)\n`);
  execFileSync('gh', ['pr', 'create', '--draft', '--base', 'main', '--head', branch, '--title', title, '--body-file', body], { cwd: dir, stdio: 'inherit' });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(`garden: ${e.message}`);
    process.exit(1);
  });
}
