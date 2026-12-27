// Launching an agent stage headless (factory/DECISIONS.md, T0-095) and reading back what it decided.
// Every agent runs in the task's worktree with no GitHub credential: the runtime's own `publish` pushes and the
// factory-merge workflow merges, so no agent needs one. agentEnv() removes every token from the environment and
// points gh and git at empty configuration, so a program an agent starts finds no stored login either.
// An agent's final message is its stage file (plan.md, review.md, ...); the runtime writes it to the run record.
import { launchedEnv } from '../../agent-guard/agent-mark.mjs';
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { killTree, startProcess, whenDone } from './processes.mjs';

export const READ_ONLY = new Set(['plan', 'audit-tests', 'review', 'e2e']);
// the builder's stages: with x-local.builderSession resume they continue one Claude Code session (T0-151); the judges
// and graders always start fresh, so they stay independent of the build
export const BUILDERS = new Set(['plan', 'implement']);
export const CHECK_STAGES = new Set(['audit-tests', 'review', 'e2e']);
const EDIT_TOOLS = ['Read', 'Grep', 'Glob', 'Edit', 'Write', 'Skill', 'Bash(pnpm *)', 'Bash(node *)', 'Bash(python *)', 'Bash(python3 *)', 'Bash(git status*)', 'Bash(git diff*)', 'Bash(git log*)', 'Bash(git show*)', 'Bash(git add *)', 'Bash(git commit *)', 'Bash(git rev-parse*)'];
export const READ_TOOLS = ['Read', 'Grep', 'Glob', 'Skill', 'Bash(git status)', 'Bash(git rev-parse HEAD)'];
const PLAN_TOOLS = [...READ_TOOLS, 'WebFetch', 'WebSearch'];
const CHECK_TOOLS = [...READ_TOOLS, 'Bash(git diff *)', 'Bash(git show *)', 'Bash(git log *)', 'Bash(pnpm test*)', 'Bash(pnpm run *)'];
const E2E_TOOLS = [...CHECK_TOOLS, 'Bash(pnpm exec playwright test*)', 'Bash(pnpm exec playwright show-report*)'];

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
    ...launchedEnv(env),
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
 * stage is bounded by the runtime's timeout alone. `resume` continues a Claude Code session by its id; a resumed
 * print-mode session does not restore its tools or permission mode, so both are passed on every launch.
 */
export function harnessArgs(type, { cwd, stage, model, lastMessage, limits, effort, resume }) {
  const readOnly = readOnlyStage(stage);
  if (type === 'claude-code') {
    const caps = [...(limits?.maxTurns ? ['--max-turns', String(limits.maxTurns)] : []), ...(limits?.maxBudgetUsd ? ['--max-budget-usd', String(limits.maxBudgetUsd)] : [])];
    return ['-p', ...(resume ? ['--resume', resume] : []), '--output-format', 'json', '--permission-mode', readOnly ? 'dontAsk' : 'acceptEdits', '--allowedTools', stageTools(stage).join(','), ...caps, ...(model ? ['--model', model] : []), ...(effort ? ['--effort', effort] : [])];
  }
  if (type === 'codex') {
    return ['exec', '--sandbox', readOnly ? 'read-only' : 'workspace-write', '-C', cwd, '--output-last-message', lastMessage, ...(model ? ['-m', model] : []), ...(effort ? ['-c', `model_reasoning_effort=${effort}`] : []), '-'];
  }
  throw new Error(`harness '${type}' has no headless mode this runtime can drive`);
}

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

export const DEEP_FILES = 5;

/** Whether a change is deep, so its review runs at extra-high effort (founder decision, 2026-12-18). */
export function isDeep({ sensitive = [], files = [] }) {
  return sensitive.length > 0 || files.filter((f) => !f.startsWith('docs/')).length >= DEEP_FILES;
}

const ADR = /^docs\/adr\/\d{4}-[^/]+\.md$/;

/**
 * A name, version or path from the change, for a prompt: anything that could read as a sentence or a heading is left out,
 * so a change cannot write to its own reviewer (FD-001 item 5).
 */
export const plain = (text) => (/^[\w.^~<>=*:@/+-]{1,120}$/.test(String(text)) ? String(text) : '(text left out: not a plain name or version)');

/**
 * Why a change is reviewed, or nothing when it is not (factory/DECISIONS.md item 5; founder decisions, 2026-12-18 and
 * 2026-12-24): it is deep, it touches an ADR, or it makes a dependency update that needs a review (`dependencies`, from
 * dependencies.mjs).
 */
export function reviewReasons({ sensitive = [], files = [], dependencies = [] }) {
  const code = files.filter((f) => !f.startsWith('docs/')).length;
  return [
    ...sensitive.map((area) => `it touches ${area}`),
    ...(code >= DEEP_FILES ? [`${code} changed files are outside docs/`] : []),
    ...files.filter((f) => ADR.test(f)).map((f) => `it changes ${plain(f)}`),
    ...dependencies,
  ];
}

export const needsReview = (change) => reviewReasons(change).length > 0;

/** What the pull request says in `Reviewed-by:`: the reviewer's provider, or none when the change gets no review. */
export function reviewerOf({ sensitive, files, dependencies, provider }) {
  return needsReview({ sensitive, files, dependencies }) ? provider : 'none';
}

/**
 * The model and effort a Claude Code stage runs on, from its tier (factory.yaml x-local.models and the stage's
 * x-local.model): `quick` (Sonnet) for the test audit and the graders, `final` (Opus) for the
 * review. The quick model runs at high effort; the final model at extra-high on a deep change and high otherwise. A
 * stage without a tier runs on its worker's model.
 */
export function stageModel({ tier, tiers, deep, workerModel }) {
  if (!tier) return { model: workerModel };
  return { model: tiers?.[tier] ?? workerModel, effort: tier === 'final' && deep ? 'xhigh' : 'high' };
}

/** A stage's limits: the factory's defaults with the stage's own overrides. */
export function stageLimits(xLocal, stage) {
  const all = xLocal?.stageLimits ?? {};
  const { stages = {}, ...defaults } = all;
  return { ...defaults, ...(stages[stage] ?? {}) };
}

/**
 * What a stage cost, from Claude Code's JSON result: dollars, turns, time and the session it ran in (to resume it,
 * T0-151); Codex reports none.
 */
/**
 * The launch a run waits with at a gate, as a step-shaped object with its stage, or null. The agent ran and was paid
 * for, but the gate stopped the run before it recorded a numbered step, so the launch lives in resume.pending only.
 */
export function pendingLaunch(record) {
  const pending = record?.resume?.pending;
  return pending?.usage ? { stage: record.resume.stage, ...pending } : null;
}

export function ownCosts(launches) {
  const totals = new Map();
  return launches.map((launch) => {
    const total = Number(launch?.usage?.costUsd ?? 0);
    const id = launch?.usage?.sessionId;
    if (!id) return total;
    const before = totals.get(id) ?? 0;
    totals.set(id, Math.max(before, total));
    return Math.max(0, total - before);
  });
}

export function usageOf(type, stdout) {
  if (type !== 'claude-code') return undefined;
  try {
    const out = JSON.parse(stdout);
    return { costUsd: out.total_cost_usd, turns: out.num_turns, durationMs: out.duration_ms, ...(out.session_id ? { sessionId: out.session_id } : {}) };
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
export async function runProcess({ command, args, cwd, env, input, timeoutMs }) {
  const child = startProcess(command[0], [...command.slice(1), ...args], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], shell: false });
  let stdout = '';
  let stderr = '';
  const timer = setTimeout(() => killTree(child), timeoutMs);
  child.stdout.on('data', (d) => (stdout += d));
  child.stderr.on('data', (d) => (stderr += d));
  child.stdin.on('error', () => {});
  child.stdin.end(input);
  const { code, signal, error } = await whenDone(child);
  clearTimeout(timer);
  return { code, signal, stdout, stderr: `${stderr}${error?.message ?? ''}` };
}

/** What an implementer asks the founder: the text of a last line `NEEDS FOUNDER: <question or reason>`, or undefined. */
export function founderQuestion(text) {
  const last = String(text).trimEnd().split(/\r?\n/).pop() ?? '';
  return /^NEEDS FOUNDER: (.*\S)\s*$/.exec(last)?.[1];
}

const VERDICTS = { APPROVE: 'pass', PASS: 'pass', 'NO-APP': 'pass', 'CHANGES REQUESTED': 'fail', FAIL: 'fail' };

// The verdicts each judgement stage may end with (factory/stages/<stage>.md): a review approves, a test audit passes.
// NO-APP, NO-SUITE and SHALLOW are not an agent's verdicts: the runtime records them itself, when no app exists
// (hasApp), when an app has no e2e suite yet (hasSuite, T0-118) and when a change needs no review (needsReview), so no
// agent is launched.
export const STAGE_VERDICTS = {
  'audit-tests': ['PASS', 'FAIL'],
  review: ['APPROVE', 'CHANGES REQUESTED'],
  e2e: ['PASS', 'FAIL'],
};

/** True when a runnable app exists: a directory under apps/ with a package.json. */
export function hasApp(root) {
  const apps = path.join(root, 'apps');
  if (!existsSync(apps)) return false;
  return readdirSync(apps, { withFileTypes: true }).some((d) => d.isDirectory() && existsSync(path.join(apps, d.name, 'package.json')));
}

/**
 * True when the e2e suite exists: a journey under tests/e2e/journeys/, where T0-098 puts them. The fixture pages of
 * T0-148 live elsewhere in tests/e2e/ and are no suite. tests/ is code-owned, so no change drops the suite without the
 * founder.
 */
export function hasSuite(root) {
  const journeys = path.join(root, 'tests', 'e2e', 'journeys');
  if (!existsSync(journeys) || !statSync(journeys).isDirectory()) return false;
  return readdirSync(journeys, { recursive: true, withFileTypes: true }).some((entry) => entry.isFile() && entry.name.endsWith('.spec.ts'));
}

/** The agent stage's ports that read what a checkout can be driven with. */
export const appPorts = (root) => ({ hasApp: () => hasApp(root), hasSuite: () => hasSuite(root) });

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
 * The review checklist for a task: the question of every rule in docs/process/rules/ that no gate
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

const NOTE_WORDS = '(?:notes?|nits?|nitpicks?|suggestions?|observations?)';
const NOTES = {
  // a review also reports on the test audit's notes, under headings that say "notes": only its own section holds what is
  // open, whatever word it uses (FD-017; the reviews of T0-015 and T0-021 said nits)
  review: new RegExp(`^(?:(?:(?:non-blocking|minor|open|remaining|other) )*${NOTE_WORDS}(?: ?(?:and|&|/|,) ?${NOTE_WORDS})*(?: for the founder)?|(?:non-blocking|minor|open|remaining|other) (?:findings?|issues?|comments?)|non-blocking|minor)$`, 'i'),
  'audit-tests': /\bnotes\b/i,
};
// a heading over notes a later review or audit settled; what it says still holds is open (FD-017)
const SETTLED = /^(?:earlier|previous|fixed|settled|resolved)\b(?!.*\b(?:open|holds?|remain(?:s|ing)?|still|valid)\b)/i;
const NOTES_LIMIT = 6000;

const bare = (text) => text.replace(/^\d+[.)]/, '').replace(/[:.]$/, '').replace(/\([^()]*\)$/, '').trim().replace(/[:.]$/, '');

/**
 * A line as a heading (FD-017): `level` for a `#` heading, and its `words` without number, brackets or colon. A line
 * that starts in bold, or is only `Notes` or `Nits`, can open a section too but ends none; `rest` is what follows the
 * bold on its line.
 */
function headingOf(line) {
  const text = line.trim();
  const marks = /^(#{1,6})[ \t]+(.*)$/.exec(line);
  if (marks) {
    const plain = marks[2].replaceAll('*', '').trim();
    return { level: marks[1].length, words: bare(plain), numbered: /^\d+[.)]/.test(plain), item: /^(?:[A-Z]{1,2}-?\d+\b|`?[\w./-]+:\d+)/.test(plain) ? 'named' : /^\d+[.)]/.test(plain) && 'numbered' };
  }
  const bold = /^\*\*([^*]+)\*\*:?(.*)$/.exec(text);
  if (bold) return { words: bare(bold[1].trim()), rest: bold[2].replace(/^[ \t]*\([^()]*\):?[ \t]*$/, '').trim() };
  return /^(?:notes?|nits?)$/i.test(bare(text)) ? { words: bare(text), rest: '' } : undefined;
}

/**
 * The lines of each section of notes in one report. A section ends at the next `#` heading of its own level or above,
 * unless that heading is one of its items (`### N1`, `### a.ts:3`); one opened in bold counts as level 3. Inside a
 * section every other line is kept, also one that reads like a title, because a lost note is worse than an extra line.
 * A `# ` line ends only a section that `# ` opened, because reviewers paste shell comments (FD-017).
 */
function noteSections(lines, stage) {
  const sections = [];
  const settled = [];
  const isFence = (line) => /^[ \t]*```[^`]*$/.test(line);
  const closed = lines.filter(isFence).length % 2 === 0; // an unclosed block must not hide the notes after it (FD-017)
  let fenced = false;
  let open;
  for (const line of lines) {
    if (closed && isFence(line)) fenced = !fenced;
    const heading = fenced ? undefined : headingOf(line);
    const { level } = heading ?? {};
    const isItem = open && level > 2 && (heading.item === 'named' || (heading.item === 'numbered' && !open.numbered));
    const ends = open && level && level <= Math.max(open.level, 2) && (level > 1 || open.level === 1) && !isItem;
    if (open && !ends) {
      open.lines.push(line);
      continue;
    }
    open = undefined;
    if (level) {
      settled.length = Math.min(settled.length, level);
      settled[level] = level > 1 && SETTLED.test(heading.words);
    }
    if (!heading || !NOTES[stage].test(heading.words) || (level && settled.some(Boolean)) || (heading.rest && stage === 'review')) continue;
    open = { level: level ?? 3, numbered: heading.numbered, lines: heading.rest ? [heading.rest] : [] };
    sections.push(open.lines);
  }
  return sections;
}

/** A panel's file holds one report after another, each ending with its verdict (FD-004). */
function reportsIn(text) {
  return text.split(/^VERDICT: .*$/m).map((report) => report.split('\n'));
}

/**
 * The notes of the review that approved `sha`, for the pull request's body (FD-017), or of the test audit that passed
 * it when nobody reviews the change (FD-016): '' when it has none, undefined when `stage` passed no such commit. They
 * are an agent's words, so they go in a code block, where GitHub reads no mention or link, and every line is indented,
 * so none reads as one of the body's own lines (Task:, Reviewed-by:). The body's readers break lines on more than a
 * newline, so every other control or separator character becomes a space. Each report's notes are cut on their own, so
 * a long report never hides another's.
 */
export function judgeNotes(text, sha, stage) {
  if (!text || readVerdict(text, sha, stage).outcome !== 'pass') return undefined;
  const plain = text.replace(/\r\n/g, '\n').replace(/[^\n\P{Cc}]|[\p{Zl}\p{Zp}]/gu, ' ');
  const quoted = reportsIn(plain)
    .flatMap((report) => noteSections(report, stage))
    .map((section) => section.filter((l) => l.trim()).map((l) => `  ${l.trim().replaceAll('```', "'''")}`).join('\n'))
    .filter(Boolean)
    .map((notes) => (notes.length > NOTES_LIMIT ? `${notes.slice(0, NOTES_LIMIT)}\n  [cut]` : notes));
  return quoted.length ? ['```text', ...quoted, '```'].join('\n') : '';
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

/**
 * A plan with its front matter first, as factory/stages/plan.md asks. Planners have wrapped the front matter in a code
 * fence (T0-133) or written a sentence before it (T0-070); both are only form, so the runtime drops what comes before
 * the front matter and unwraps a fence, rather than spending a planner run on it. Text it cannot place is left as it is.
 */
export function normalizePlan(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex((l) => l.trimEnd() === '---' || /^```/.test(l));
  if (start === -1) return text;
  if (lines[start].trimEnd() === '---') return lines.slice(start).join('\n');
  const end = lines.findIndex((l, i) => i > start && /^```\s*$/.test(l));
  if (end === -1) return text;
  const inner = lines.slice(start + 1, end);
  const body = inner[0]?.trimEnd() === '---' ? inner.slice(1, inner.at(-1)?.trimEnd() === '---' ? -1 : undefined) : inner;
  return ['---', ...body, '---', ...lines.slice(end + 1)].join('\n');
}

/** Checks a plan's front matter (factory/stages/plan.md). Returns its fields, or the problems that send it back. */
export function readPlan(text, taskId) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(normalizePlan(text));
  if (!m) return { problems: ['the plan has no YAML front matter: start the message with a --- line, the fields, then a --- line'] };
  let plan;
  try {
    plan = parse(m[1]);
  } catch (e) {
    return { problems: [`the front matter is not YAML: ${e.message}. Quote a value that holds ': ' or '#', or write it as a block scalar (|)`] };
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
 * The harness for a stage: its worker's own. The review is a fresh session given nothing from the
 * build; it may run on the builder's provider (founder decision, 2026-12-17, factory/DECISIONS.md item 5), so the
 * merge does not wait for a second provider.
 */
export function chooseHarness({ worker }) {
  return worker.harness?.type ?? 'claude-code';
}

/** The prompt for one stage: the worker's instructions, the stage's, the task file and what earlier stages left. */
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

/** The tokens a Claude Code stage used, from its JSON result (T0-153); Codex reports none. */
export function tokensOf(type, stdout) {
  if (type !== 'claude-code') return undefined;
  try {
    const u = JSON.parse(stdout).usage;
    if (!u || typeof u !== 'object') return undefined;
    return { input: u.input_tokens ?? 0, output: u.output_tokens ?? 0, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 };
  } catch {
    return undefined;
  }
}
