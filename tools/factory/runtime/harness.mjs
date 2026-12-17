// Launching an agent stage headless (factory/DECISIONS.md, T0-095) and reading back what it decided.
// Every agent runs in the task's worktree with no GitHub credential: the runtime's own `publish` pushes and the
// factory-merge workflow merges, so no agent needs one. agentEnv() removes every token from the environment and
// points gh and git at empty configuration, so a program an agent starts finds no stored login either.
// An agent's final message is its stage file (plan.md, review.md, ...); the runtime writes it to the run record.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';

// stages whose worker edits nothing and gets no git identity; implement is the only stage that edits
export const READ_ONLY = new Set(['plan', 'audit-tests', 'review', 'cross-review', 'e2e']);
// stages that judge a commit: they may run the repository's own scripts and read git history to prove a finding,
// and the runtime fails them if they moved HEAD or changed a file (agent-stage.mjs worktreeChange)
export const CHECK_STAGES = new Set(['audit-tests', 'review', 'cross-review', 'e2e']);
// the commands an editing agent may run; everything else is refused by the harness, and the agent guard still applies
const EDIT_TOOLS = ['Read', 'Grep', 'Glob', 'Edit', 'Write', 'Skill', 'Bash(pnpm *)', 'Bash(node *)', 'Bash(python *)', 'Bash(python3 *)', 'Bash(git status*)', 'Bash(git diff*)', 'Bash(git log*)', 'Bash(git show*)', 'Bash(git add *)', 'Bash(git commit *)', 'Bash(git rev-parse*)'];
// every agent reads files and loads skills; a planner also reads vendor and package documentation on the web
export const READ_TOOLS = ['Read', 'Grep', 'Glob', 'Skill', 'Bash(git status)', 'Bash(git rev-parse HEAD)'];
const PLAN_TOOLS = [...READ_TOOLS, 'WebFetch', 'WebSearch'];
// a judging agent also reads history and runs the repository's own test and package scripts, never an interpreter
// or a package manager command that installs; the agent guard refuses git's --output, which writes a file
const CHECK_TOOLS = [...READ_TOOLS, 'Bash(git diff *)', 'Bash(git show *)', 'Bash(git log *)', 'Bash(pnpm test*)', 'Bash(pnpm run *)'];
// the e2e explorer also drives the built app in a browser; never `playwright install`, which downloads browsers
const E2E_TOOLS = [...CHECK_TOOLS, 'Bash(pnpm exec playwright test*)', 'Bash(pnpm exec playwright show-report*)'];

// the pseudo-stage a scorer's grader runs as: it reads, and changes nothing
export const SCORE = 'score';
const readOnlyStage = (stage) => READ_ONLY.has(stage) || stage === SCORE;

/** The tools a Claude Code agent may use in a stage. */
export function stageTools(stage) {
  if (stage === SCORE) return READ_TOOLS;
  if (stage === 'plan') return PLAN_TOOLS;
  if (stage === 'e2e') return E2E_TOOLS;
  if (CHECK_STAGES.has(stage)) return CHECK_TOOLS;
  if (READ_ONLY.has(stage)) return READ_TOOLS;
  return EDIT_TOOLS;
}

// names that can carry a credential; none of them reaches an agent
const SECRET_NAME = /TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|^GH_|^GITHUB_|^GIT_ASKPASS$|^SSH_ASKPASS$|^SSH_AUTH_SOCK$|^GCM_/i;

/**
 * The environment an agent runs in: the runtime's, without credentials, with gh and git pointed at empty
 * configuration under `scratch`. git signs commits as the agent account when `identity` gives a signing key.
 */
export function agentEnv(base, scratch, identity) {
  const env = {};
  for (const [k, v] of Object.entries(base)) if (!SECRET_NAME.test(k)) env[k] = v;
  const gh = path.join(scratch, 'gh');
  mkdirSync(gh, { recursive: true });
  const gitconfig = path.join(scratch, 'gitconfig');
  const lines = ['[credential]', '\thelper =', '[core]', '\taskPass ='];
  if (identity) {
    lines.push('[user]', `\tname = ${identity.name}`, `\temail = ${identity.email}`);
    if (identity.signingKey) lines.push(`\tsigningkey = ${identity.signingKey}`, '[gpg]', '\tformat = ssh', '[commit]', '\tgpgsign = true');
  }
  writeFileSync(gitconfig, `${lines.join('\n')}\n`);
  return {
    ...env,
    GH_CONFIG_DIR: gh,
    GH_PROMPT_DISABLED: '1',
    GIT_CONFIG_GLOBAL: gitconfig,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '0',
    GCM_INTERACTIVE: 'never',
  };
}

/**
 * The command line that runs one stage headless in `cwd`. The prompt goes to standard input. `limits` caps a
 * Claude Code stage's turns and spend (factory.yaml `x-local.stageLimits`); Codex has no such flags, so its
 * stage is bounded by the runtime's timeout alone.
 */
export function harnessArgs(type, { cwd, stage, model, lastMessage, limits, effort }) {
  const readOnly = readOnlyStage(stage);
  if (type === 'claude-code') {
    const caps = [...(limits?.maxTurns ? ['--max-turns', String(limits.maxTurns)] : []), ...(limits?.maxBudgetUsd ? ['--max-budget-usd', String(limits.maxBudgetUsd)] : [])];
    return ['-p', '--output-format', 'json', '--permission-mode', readOnly ? 'dontAsk' : 'acceptEdits', '--allowedTools', stageTools(stage).join(','), ...caps, ...(model ? ['--model', model] : []), ...(effort ? ['--effort', effort] : [])];
  }
  if (type === 'codex') {
    return ['exec', '--sandbox', readOnly ? 'read-only' : 'workspace-write', '-C', cwd, '--output-last-message', lastMessage, ...(model ? ['-m', model] : []), '-'];
  }
  throw new Error(`harness '${type}' has no headless mode this runtime can drive`);
}

// What a provider says when it cannot serve the run right now (usage or rate limit, quota, overload), as opposed to
// an agent that ran and failed.
const LIMIT = /usage limit|rate[ -]?limit|\bquota\b|too many requests|\boverloaded\b|service unavailable|insufficient_quota|hit your (usage |session |weekly )?limit|limit reached|try again (at|later|in)\b/i;
const OUTAGE_STATUS = new Set([429, 503, 529]);

/**
 * Why a failed launch was its provider's outage rather than the agent's failure, or null. Only what the harness
 * itself reports counts, never the prompt or the agent's work: `codex exec` echoes the whole prompt into stderr, so
 * only its own `ERROR:` lines at the end are read; Claude Code reports an API error in its JSON result
 * (`api_error_status`, `api_error_type`, or an error `result`). A provider outage pauses the run
 * (factory/DECISIONS.md item 8); it is never a judgement.
 */
export function providerOutage(type, { code, stderr = '', stdout = '' }) {
  if (code === 0) return null;
  if (type === 'codex') {
    // the last error codex reports is the one that ended the run; an earlier retry notice does not speak for it
    const last = String(stderr).split(/\r?\n/).slice(-40).map((l) => l.trim()).findLast((l) => l.startsWith('ERROR:'));
    return last && (LIMIT.test(last) || /\b(429|503|529)\b/.test(last)) ? last.slice(0, 300) : null;
  }
  if (type === 'claude-code') {
    let result;
    try {
      result = JSON.parse(String(stdout).trim().split(/\r?\n/).at(-1) ?? '');
    } catch {
      result = null;
    }
    // a result line too long to keep whole still names its API error status
    const status = !result && String(stdout).match(/"api_error_status":\s*(\d{3})/);
    if (status && OUTAGE_STATUS.has(Number(status[1]))) return `API error ${status[1]}`;
    if (result && typeof result === 'object') {
      if (OUTAGE_STATUS.has(Number(result.api_error_status))) return `API error ${result.api_error_status}${result.api_error_type ? ` ${result.api_error_type}` : ''}`;
      if (/rate_limit|overloaded/i.test(String(result.api_error_type ?? ''))) return `API error ${result.api_error_type}`;
      if (result.is_error && typeof result.result === 'string' && LIMIT.test(result.result)) return result.result.trim().slice(0, 300);
      return null;
    }
    const hit = String(stderr).split(/\r?\n/).map((l) => l.trim()).find((l) => /^API Error: (429|503|529)\b/.test(l) || (/^(API )?Error\b/.test(l) && LIMIT.test(l)));
    return hit ? hit.slice(0, 300) : null;
  }
  return null;
}

/** The reviewer a review falls back to when its provider is out: a fresh Claude Code session, never handed the other review. */
export const FALLBACK_REVIEWER = 'claude-code';

/** The fallback reviewer's effort: extra high for money, sign-in and security modules, high otherwise (founder decision, 2026-12-17). */
export const fallbackEffort = (sensitive) => (sensitive.length ? 'xhigh' : 'high');

/** A stage's limits: the factory's defaults with the stage's own overrides. */
export function stageLimits(xLocal, stage) {
  const all = xLocal?.stageLimits ?? {};
  const { stages = {}, ...defaults } = all;
  return { ...defaults, ...(stages[stage] ?? {}) };
}

/** What a stage cost, from Claude Code's JSON result; Codex reports none. */
export function usageOf(type, stdout) {
  if (type !== 'claude-code') return undefined;
  try {
    const out = JSON.parse(stdout);
    return { costUsd: out.total_cost_usd, turns: out.num_turns, durationMs: out.duration_ms };
  } catch {
    return undefined;
  }
}

/** The agent's final message from its harness output. */
export function finalMessage(type, stdout, lastMessageText) {
  if (type === 'claude-code') {
    const out = JSON.parse(stdout);
    if (out.is_error) throw new Error(`claude-code reported an error: ${out.result ?? out.subtype}`);
    return String(out.result ?? '');
  }
  return lastMessageText ?? '';
}

/** Runs a harness process to completion. `command` overrides the executable (tests use a stub). */
export function runProcess({ command, args, cwd, env, input, timeoutMs }) {
  return new Promise((resolve) => {
    const child = spawn(command[0], [...command.slice(1), ...args], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], shell: false, windowsHide: true });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', (e) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: `${stderr}${e.message}` });
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, signal, stdout, stderr });
    });
    child.stdin.end(input);
  });
}

const VERDICTS = { APPROVE: 'pass', PASS: 'pass', 'NO-APP': 'pass', 'CHANGES REQUESTED': 'fail', FAIL: 'fail' };

// The verdicts each judgement stage may end with (factory/stages/<stage>.md): a review approves, a test audit passes.
// NO-APP is not an agent's verdict: the runtime records it itself when no app exists (hasApp).
export const STAGE_VERDICTS = {
  'audit-tests': ['PASS', 'FAIL'],
  review: ['APPROVE', 'CHANGES REQUESTED'],
  'cross-review': ['APPROVE', 'CHANGES REQUESTED'],
  e2e: ['PASS', 'FAIL'],
};

/** True when a runnable app exists: a directory under apps/ with a package.json. */
export function hasApp(root) {
  const apps = path.join(root, 'apps');
  if (!existsSync(apps)) return false;
  return readdirSync(apps, { withFileTypes: true }).some((d) => d.isDirectory() && existsSync(path.join(apps, d.name, 'package.json')));
}

/** The diff as a stage input. A diff over `limit` characters is cut, and the agent is told how to read the rest. */
export function diffInput(diff, limit = 80000) {
  if (diff.length <= limit) return diff;
  return `${diff.slice(0, limit)}\n\n[The diff is ${diff.length} characters; only the first ${limit} are shown above. Read the rest with \`git diff origin/main...HEAD -- <path>\` for every changed file (\`git diff --stat origin/main...HEAD\` lists them) before you give a verdict. A verdict on part of the diff is not a verdict.]`;
}

const STAGE_ORDER = ['0', 'A', 'B', 'C', 'D', 'E'];

/** The stage tag of a task: its own `stage`, or the one in its id (T0-041 is stage 0, TA-009 stage A). */
export function taskStage(task) {
  return String(task.stage ?? /^T([0-9A-Z])/.exec(task.id)?.[1] ?? '0');
}

/**
 * The review checklist for a task: the question of every rule in docs/process/rule-register.yaml that no gate
 * decides and that applies at the task's stage or earlier. Gate-enforced rules are left out: verify proved them.
 */
export function reviewChecklist(register, stage) {
  const at = STAGE_ORDER.indexOf(String(stage));
  return (register?.rules ?? [])
    .filter((r) => r.enforcement?.kind === 'review' && STAGE_ORDER.indexOf(String(r.stage)) <= at)
    .map((r) => `- ${r.id} (${(r.skills ?? []).join(', ')}): ${r.enforcement.checklist}`)
    .join('\n');
}

/** The prompt that grades one stage or run with a scorer (factory/scorers/<name>/scorer.md). */
export function scorerPrompt({ scorer, material }) {
  const labels = scorer.labels.map((l) => l.value);
  return [
    `You grade one result of this repository's software factory with the scorer "${scorer.name}": ${scorer.description}`,
    'You change nothing. Read files only if the material below does not settle a label.',
    scorer.text.trim(),
    ...Object.entries(material).map(([name, text]) => `## ${name}\n\n${text}`),
    `## Your answer\n\nGive your reasons in a few lines, then end with exactly one line: \`LABEL: <${labels.join('|')}>\`.`,
  ].join('\n\n');
}

/** The label a grader's answer ends with, and its score, or an error when the last line is not a known label. */
export function readLabel(text, scorer) {
  const last = String(text).trimEnd().split(/\r?\n/).pop() ?? '';
  const m = /^LABEL: ([a-z-]+)$/.exec(last.trim());
  const label = m && scorer.labels.find((l) => l.value === m[1]);
  if (!label) return { error: `the last line is not a LABEL line for ${scorer.name}: '${last.slice(0, 80)}'` };
  return { label: label.value, score: label.score, passed: label.score >= scorer.passingScore };
}

/** The outcome a stage file's last line records for exactly `sha`, or a failure saying why it does not count. */
export function readVerdict(text, sha, stage) {
  const allowed = STAGE_VERDICTS[stage];
  if (!allowed) throw new Error(`stage '${stage}' does not end with a verdict`);
  const last = text.trimEnd().split(/\r?\n/).pop() ?? '';
  const m = /^VERDICT: (APPROVE|PASS|NO-APP|CHANGES REQUESTED|FAIL) ([0-9a-f]{40})$/.exec(last);
  if (!m) return { outcome: 'fail', reason: `the last line is not a VERDICT line: '${last.slice(0, 80)}'` };
  if (!allowed.includes(m[1])) return { outcome: 'fail', reason: `${stage} ends with ${allowed.join(' or ')}, not ${m[1]}` };
  if (m[2] !== sha) return { outcome: 'fail', reason: `the verdict is for ${m[2]}, not the head ${sha}` };
  return { outcome: VERDICTS[m[1]], verdict: m[1] };
}

/** Checks a plan's front matter (factory/stages/plan.md). Returns its fields, or the problems that send it back. */
export function readPlan(text, taskId) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!m) return { problems: ['the plan has no YAML front matter'] };
  let plan;
  try {
    plan = parse(m[1]);
  } catch (e) {
    return { problems: [`the front matter is not YAML: ${e.message}`] };
  }
  const problems = [];
  if (plan?.task !== taskId) problems.push(`task is '${plan?.task}', not ${taskId}`);
  if (!/^[0-9a-f]{40}$/.test(String(plan?.commit ?? ''))) problems.push('commit is not a full SHA');
  if (!Array.isArray(plan?.criteria) || plan.criteria.length === 0) problems.push('criteria is empty');
  for (const [i, c] of (Array.isArray(plan?.criteria) ? plan.criteria : []).entries()) {
    for (const key of ['id', 'text', 'source', 'proof', 'failsWhen']) if (!c?.[key]) problems.push(`criteria[${i}] has no ${key}`);
  }
  if (!Array.isArray(plan?.files) || plan.files.length === 0) problems.push('files is empty');
  if (!Array.isArray(plan?.openQuestions ?? [])) problems.push('openQuestions is not a list');
  return problems.length ? { problems } : { plan: { ...plan, openQuestions: plan.openQuestions ?? [] } };
}

/**
 * The harness for a stage. A review of a sensitive module runs on a provider other than the builder's
 * (docs/process/AGENT_OPERATING_MANUAL.md). The cross-review always runs on a provider other than the one that
 * ran the review (factory/DECISIONS.md item 8). With no such provider available the stage cannot run.
 */
export function chooseHarness({ stage, worker, builderProvider, sensitive, harnesses, reviewProvider }) {
  const own = worker.harness?.type ?? 'claude-code';
  if (stage === 'cross-review') {
    if (!reviewProvider) throw new Error('the cross-review needs the provider that ran the review, and the review has not run');
    const second = Object.entries(harnesses).find(([type, h]) => h.provider !== reviewProvider && type !== 'antigravity');
    if (!second) throw new Error(`the cross-review needs a provider other than ${reviewProvider}, and none is configured`);
    return second[0];
  }
  if (stage !== 'review' || !sensitive.length || harnesses[own]?.provider !== builderProvider) return own;
  const other = Object.entries(harnesses).find(([type, h]) => h.provider !== builderProvider && type !== 'antigravity');
  if (!other) throw new Error(`a sensitive change (${sensitive.join(', ')}) needs a reviewer from a provider other than ${builderProvider}, and none is configured`);
  return other[0];
}

/**
 * The harnesses that would run the review and the cross-review of a change, sensitive or not. Throws, naming
 * what is missing, when either cannot run, so a run can refuse to start rather than stop at the second review.
 */
export function reviewHarnesses({ worker, builderProvider, harnesses, sensitive = [] }) {
  const review = chooseHarness({ stage: 'review', worker, builderProvider, sensitive, harnesses });
  const crossReview = chooseHarness({ stage: 'cross-review', worker, builderProvider, sensitive, harnesses, reviewProvider: harnesses[review].provider });
  return { review, crossReview };
}

/** What stops the reviews from running on these harnesses, for a plain change and for a sensitive one. */
export function reviewProblems({ worker, builderProvider, harnesses }) {
  const problems = [];
  for (const sensitive of [[], ['a sensitive module']]) {
    try {
      reviewHarnesses({ worker, builderProvider, harnesses, sensitive });
    } catch (e) {
      problems.push(e.message);
    }
  }
  return [...new Set(problems)];
}

/** The prompt for one stage: the worker's instructions, the stage's, the task row and what earlier stages left. */
export function stagePrompt({ workerText, stageText, task, stageFile, headSha, inputs }) {
  const parts = [
    workerText.trim(),
    stageText.trim(),
    `## The task\n\n\`\`\`yaml\n${JSON.stringify(task, null, 2)}\n\`\`\``,
    headSha ? `## The head commit\n\n${headSha}` : '',
    ...Object.entries(inputs).map(([name, text]) => `## ${name}\n\n${text}`),
    `## Your answer\n\nYour final message is the complete content of \`${stageFile}\`. The runtime saves it in the run record; do not write that file yourself.`,
  ];
  return parts.filter(Boolean).join('\n\n');
}

/** Saves a stage file in the run record directory. */
export function saveStageFile(dir, name, text) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, name), text.endsWith('\n') ? text : `${text}\n`);
}
