// Launching an agent stage headless (factory/DECISIONS.md, T0-095) and reading back what it decided.
// Every agent runs in the task's worktree with no GitHub credential: the runtime's own `publish` pushes and the
// factory-merge workflow merges, so no agent needs one. agentEnv() removes every token from the environment and
// points gh and git at empty configuration, so a program an agent starts finds no stored login either.
// An agent's final message is its stage file (plan.md, review.md, ...); the runtime writes it to the run record.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';

// stages whose worker only reads; the rest may edit files in the worktree
export const READ_ONLY = new Set(['plan', 'audit-tests', 'review', 'cross-review', 'e2e']);
// the commands an editing agent may run; everything else is refused by the harness, and the agent guard still applies
const EDIT_TOOLS = ['Read', 'Grep', 'Glob', 'Edit', 'Write', 'Bash(pnpm *)', 'Bash(node *)', 'Bash(python *)', 'Bash(python3 *)', 'Bash(git status*)', 'Bash(git diff*)', 'Bash(git log*)', 'Bash(git show*)', 'Bash(git add *)', 'Bash(git commit *)', 'Bash(git rev-parse*)'];
// a read-only worker reads files and runs nothing: no interpreter, no package manager, and no git command that
// takes diff options (`--output` writes a file). The diff and the verify results come in its prompt.
export const READ_TOOLS = ['Read', 'Grep', 'Glob', 'Bash(git status)', 'Bash(git rev-parse HEAD)'];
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

/** The command line that runs one stage headless in `cwd`. The prompt goes to standard input. */
export function harnessArgs(type, { cwd, readOnly, model, lastMessage }) {
  if (type === 'claude-code') {
    const tools = readOnly ? READ_TOOLS : EDIT_TOOLS;
    return ['-p', '--output-format', 'json', '--permission-mode', readOnly ? 'dontAsk' : 'acceptEdits', '--allowedTools', tools.join(','), ...(model ? ['--model', model] : [])];
  }
  if (type === 'codex') {
    return ['exec', '--sandbox', readOnly ? 'read-only' : 'workspace-write', '-C', cwd, '--output-last-message', lastMessage, ...(model ? ['-m', model] : []), '-'];
  }
  throw new Error(`harness '${type}' has no headless mode this runtime can drive`);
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
export const STAGE_VERDICTS = {
  'audit-tests': ['PASS', 'FAIL'],
  review: ['APPROVE', 'CHANGES REQUESTED'],
  'cross-review': ['APPROVE', 'CHANGES REQUESTED'],
  e2e: ['PASS', 'FAIL', 'NO-APP'],
};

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
