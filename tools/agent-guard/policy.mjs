import path from "node:path";
import { fileURLToPath } from "node:url";
import { AGENT_MARK } from "./agent-mark.mjs";
import { HEREDOC, PACKAGE_RUNNERS, SHELLS, mergesPullRequest, programCalls, runsString, shellPayload, simpleCommands } from "./merge-rule.mjs";
// The one guard policy for every agent harness (Claude Code, Codex, Antigravity). Pure functions only:
// tools/agent-guard/hook.mjs turns each harness's event into a call here and the answer into that
// harness's output. Hooks are a guardrail, not the boundary: required CI checks and the rulesets on main
// are (docs/process/AGENT_OPERATING_MANUAL.md, "Enforcement").
//
// A decision is null (allow), { decision: "ask", reason } or { decision: "deny", reason }.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const deny = (reason) => ({ decision: "deny", reason });
const ask = (reason) => ({ decision: "ask", reason });

/** Replaces quoted strings so a commit message that mentions a flag does not trigger a rule. */
export function stripQuoted(command) {
  return command.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');
}

/** Removes heredoc bodies, which are file content being written, not commands being run. */
export function stripHeredocs(command) {
  return command.replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2(?=\n|$)/g, "<<$2");
}

const HOOKS_PATH = /core\.hookspath/i;
export const CREDENTIAL_PATH = /(?:^|[\s"'=:/\\])(?:\.ssh[\\/](?!known_hosts\b)|\.aws[\\/]credentials|\.gnupg[\\/]|\.config[\\/]gh[\\/]hosts|\.git-credentials\b|\.docker[\\/]config\.json|\.pgpass\b)/i;

// A run record holds the founder's answers and the stage a run resumes at, so whoever writes one could skip founder_plan (FD-001 item 9).
const RUN_RECORDS = /\.factory[. ]*[\\/]+runs(?![\w-])|(?<![\w-])founder-(?:plan|answers)\.json/i;
const RECORDS_CHANGE = "Files in .factory/runs hold the founder's answers and a run's state. Only the factory's runtime writes them; an agent reads them with cat, grep or jq. The founder answers with pnpm factory approve or revise.";
const READERS = new Set(["cat", "head", "tail", "less", "grep", "rg", "ls", "wc", "jq", "sed", "awk", "sort", "cut", "du", "find", "cd", "echo", "printf", "read", "test", "[", "diff", "stat", "true", "for", "done", "fi", "get-content", "gc", "type", "get-childitem", "gci", "dir", "select-string", "select-object", "test-path", "convertfrom-json"]);
// the options that make a reader write, or run another program (FD-001 item 9)
const WRITING_OPTION = { sed: /^(-[a-zA-Z]*i|--in-place)/, awk: /[>|]|system/, sort: /^(-o|--output)/, rg: /^--pre/, find: /^-(delete|exec|ok|fprint|fls)/, git: /^(-O|--open-files|-o|--output)/ };
const GIT_READS = new Set(["commit", "log", "show", "diff", "status", "grep", "check-ignore"]);

/** The texts of a command that a shell runs: itself, what a shell reads from its standard input, and the string `npx -c` or `pnpm -c exec` runs (FD-001 item 9). */
function shellTexts(rawCommand) {
  const calls = programCalls(rawCommand);
  const texts = [rawCommand];
  if (calls.some(({ program, args }) => SHELLS.has(program) && shellPayload(program, args)?.kind === "stdin")) {
    texts.push(...[...rawCommand.matchAll(HEREDOC)].map((m) => m[4]), ...calls.map(({ args }) => args.join(" ")));
  }
  for (const { program, args } of calls) if (PACKAGE_RUNNERS.has(program) && runsString(args)) texts.push(...args.filter((a) => /\s/.test(a)));
  return texts;
}

function isReader({ program, args }) {
  if (args.some((a) => WRITING_OPTION[program]?.test(a))) return false;
  if (READERS.has(program)) return true;
  if (program === "git") {
    let k = 0;
    while (k < args.length && /^-/.test(args[k])) k += GIT_VALUE_OPTIONS.has(args[k]) ? 2 : 1;
    return GIT_READS.has(args[k]);
  }
  return (program === "gh" && ["pr", "issue"].includes(args[0])) || (program === "node" && args.includes("--test") && !args.some((a) => /^(-e|--eval|-p|--print)/.test(a)));
}

/** The files a simple command's redirects write (FD-001 item 9). */
const redirectTargets = (words) => words.flatMap((w, i) => { const m = /^(?:\d|&)?>>?(.*)$/.exec(w) ?? /^[^\s>]+>>?([^\s>]+\.\w+)$/.exec(w); return m ? [m[1] || (words[i + 1] ?? "")] : []; });

/**
 * True when a command changes a run record (FD-001 item 9). Each simple command is judged alone: one that names a record
 * must be a known reader, and no redirect may write one. A relative name is read against `cwd` and the `cd`s before it.
 * `2>&1` copies a descriptor and writes no file, so it is taken out first.
 */
export function changesRunRecord(rawCommand, cwd = "") {
  return shellTexts(rawCommand.replaceAll(">|", ">").replace(/\d?[<>]&[\d-]/g, "")).some((text) => [false, true].some((powershell) => {
    if (simpleCommands(stripHeredocs(text), 0, { literalBackslash: powershell }).some((words) => redirectTargets(words).some((t) => RUN_RECORDS.test(t)))) return true;
    const calls = programCalls(text, { powershell }).map((call) => (/^\$\w+$/.test(call.program) && call.args[0] === "=" ? { ...call, program: (call.args[1] ?? "").toLowerCase(), args: call.args.slice(2) } : call));
    const names = ({ program, args, dir }) => {
      const base = path.posix.normalize((dir && /^([\\/]|[A-Za-z]:)/.test(dir) ? dir : `${cwd}/${dir ?? ""}`).replaceAll("\\", "/"));
      if (RUN_RECORDS.test(base)) return { named: true, written: redirectTargets(args).some((t) => t && !/^([\\/]|[A-Za-z]:|\$null)/.test(t)) };
      const relative = /(^|\/)\.factory\/*$/i.test(base) ? /^(\.[\\/])*runs(?![\w-])/i : null;
      const is = (w) => RUN_RECORDS.test(w) || Boolean(relative?.test(w));
      return { named: [program, ...args].some(is), written: redirectTargets(args).some(is) };
    };
    const found = calls.map((call) => ({ call, ...names(call) }));
    // a loop or xargs hands the names on, so there every program must be a reader (FD-001 item 9)
    const handsOn = found.some((f) => f.named) && (found.some((f) => f.named && f.call.program === "for") || /\bxargs\b|\bforeach/i.test(text));
    return found.some((f) => f.written || ((f.named || handsOn) && !isReader(f.call)));
  }));
}

/** Decides whether a shell command (bash or PowerShell) may run. `mayStartRun`: it may start a factory run (FD-001 item 9). `cwd`: where it runs. */
export function decideCommand(rawCommand, { mayStartRun = false, cwd = "" } = {}) {
  const command = stripHeredocs(rawCommand);
  const bare = stripQuoted(command);
  if (/\bgit\b[^|;&\n]*\s--no-veri\w*/.test(bare)) {
    return deny("--no-verify skips the repository hooks (test quality, hygiene, secret scan, commit format). Fix the failure instead.");
  }
  if (/\bgit\b[^|;&\n]*\scommit\b[^|;&\n]*\s-[a-zA-Z]*n[a-zA-Z]*(\s|$)/.test(bare)) {
    return deny("git commit -n is --no-verify. Fix the failing hook instead.");
  }
  if (/--no-gpg-sign|commit\.gpgsign=false/i.test(bare) || /\bgit\b[^|;&\n]*\s-c\s+commit\.gpgsign=false/i.test(command)) {
    return deny("Do not bypass commit signing.");
  }
  if (/\bgit\b[^|;&\n]*\s-c\s+core\.hookspath/i.test(command) || (/GIT_CONFIG_(PARAMETERS|KEY_\d+|VALUE_\d+)/.test(command) && HOOKS_PATH.test(command))) {
    return deny("core.hooksPath points git at .githooks. Do not override it.");
  }
  for (const m of command.matchAll(/\bgit\b[^|;&\n]*\bconfig\b([^|;&\n]*)core\.hookspath([^|;&\n]*)/gi)) {
    const before = m[1], after = m[2].trim();
    const writes = after !== "" || /--(?:unset|replace-all|add|rename-section|remove-section|edit)\b|\b(?:set|unset)\s/.test(before);
    if (writes) return deny("core.hooksPath points git at .githooks. Do not change it.");
  }
  if (/\bgit\b[^|;&\n]*\bpush\b[^|;&\n]*(\s--force(?!-with-lease)\b|\s-[a-zA-Z]*f[a-zA-Z]*(\s|$)|\s\+\S)/.test(bare)) {
    return deny("Force-push rewrites shared history. Use a new commit, or ask the repository owner.");
  }
  if (setsLocalCiSkip(rawCommand)) {
    return deny("CI_LOCAL_SKIP lets a person push without local CI; agents never set it. Start Docker so the pre-push hook runs CI, or ask the founder (factory/DECISIONS.md FD-012).");
  }
  if (writesGitOutput(rawCommand)) {
    return deny("This would write git's output to a file (--output, a redirect, or a $ or backtick expansion that could become either). Read the output instead; a judging stage changes nothing.");
  }
  // No agent merges or approves a pull request, dispatches a workflow, answers founder_plan, or reads or switches the GitHub login
  // (docs/process/ENGINEERING_WORKFLOW.md section 4, factory/DECISIONS.md).
  let merges = true; // the rule fails closed if it cannot read the command
  try { merges = mergesPullRequest(rawCommand, { mayStartRun }); } catch { }
  if (merges) {
    return deny("No agent merges or approves a pull request, dispatches a workflow, answers the founder's plan gate, or reads or switches the GitHub login; the founder or the factory's merge stage does (factory/DECISIONS.md). Only the founder's own Claude Code session starts a factory run, when they ask for it (FD-001 item 9). Leave it ready for review.");
  }
  if (dropsAgentMark(rawCommand)) {
    return deny("FACTORY_AGENT marks an agent that a script launched. No command removes it (FD-001 item 9).");
  }
  if (changesRunRecord(rawCommand, cwd)) return deny(RECORDS_CHANGE);
  if (CREDENTIAL_PATH.test(command)) {
    return deny("This command names a credential store (SSH keys, cloud, GitHub, npm or Docker credentials). Agents never read or copy credentials.");
  }
  if (/\bgit\b[^|;&\n]*\bpush\b[^|;&\n]*--force-with-lease/.test(bare)) return ask("--force-with-lease rewrites remote history.");
  if (/\bgit\b[^|;&\n]*\breset\b[^|;&\n]*--hard/.test(bare)) return ask("git reset --hard discards uncommitted work.");
  if (/\bgit\b[^|;&\n]*\bclean\b[^|;&\n]*\s-[a-zA-Z]*f/.test(bare)) return ask("git clean -f deletes untracked files.");
  if (/\bgit\b[^|;&\n]*\bbranch\b[^|;&\n]*\s-D\b/.test(bare)) return ask("git branch -D deletes a branch even if it is unmerged.");
  const recursive =
    /\brm\b[^|;&\n]*\s-[a-zA-Z]*r[a-zA-Z]*f|\brm\b[^|;&\n]*\s-[a-zA-Z]*f[a-zA-Z]*r/.test(bare) ||
    /\b(Remove-Item|rm|ri|del)\b[^|;&\n]*\s-Recurse\b/i.test(bare);
  if (recursive && /\s(\/|~|\$HOME|\$env:USERPROFILE|[A-Za-z]:\\?|\.git[\\/]?|\*|\.)(\s|$)/i.test(bare)) {
    return deny("Refusing a recursive delete of the repository root, home, a drive, .git or a bare wildcard.");
  }
  for (const target of writeTargets(command)) {
    const decision = decidePath(target);
    if (decision) return { ...decision, reason: `The command writes ${target}. ${decision.reason}` };
  }
  return null;
}

const PR_TEXT_FLAGS = { "-t": "title", "--title": "title", "-b": "body", "--body": "body", "-F": "bodyFile", "--body-file": "bodyFile", "-R": "repo", "--repo": "repo", "-H": "head", "--head": "head", "-B": "base", "--base": "base" };
// the other flags of gh pr create and gh pr edit that take a value, so their value is never read as the pull request number (https://cli.github.com/manual/gh_pr_edit)
const PR_OTHER_VALUE_FLAGS = new Set(["-a", "--assignee", "-l", "--label", "-m", "--milestone", "-p", "--project", "-r", "--reviewer", "-T", "--template", "--recover", "--add-assignee", "--add-label", "--add-project", "--add-reviewer", "--remove-assignee", "--remove-label", "--remove-project", "--remove-reviewer"]);

/**
 * The pull request text each `gh pr create` (or `new`) or `gh pr edit` in a command would send, so the hook can run
 * CI's own title, body and scope checks on it first (factory/DECISIONS.md FD-012). An edit that sets neither a title
 * nor a body is left out. Fields not given are null; `dir` is the last `cd` before it; `fill` is set when gh would
 * write text the command does not give.
 */
export function pullRequestWrites(rawCommand, { powershell = false } = {}) {
  const heredocs = new Map([...rawCommand.matchAll(HEREDOC)].map((m) => [m[2], m[4]]));
  const writes = [];
  for (const { program, args, dir } of programCalls(rawCommand, { powershell })) {
    if (program !== "gh") continue;
    const pr = { action: null, number: null, title: null, body: null, bodyFile: null, repo: null, head: null, base: null, fill: false, dir };
    let i = 0;
    for (; i < args.length && args[i] !== "pr"; i += 1) if (args[i] === "-R" || args[i] === "--repo") pr.repo = args[++i] ?? "";
    if (args[i] !== "pr") continue;
    const rest = args.slice(i + 1);
    let k = 0;
    while (k < rest.length && /^-/.test(rest[k])) {
      if (/^(-R|--repo)$/.test(rest[k])) pr.repo = rest[k + 1] ?? "";
      k += /^(-R|--repo)$/.test(rest[k]) ? 2 : 1;
    }
    const sub = rest[k];
    if (!["create", "new", "edit"].includes(sub)) continue;
    pr.action = sub === "edit" ? "edit" : "create";
    const words = rest.slice(k + 1);
    for (let n = 0; n < words.length; n += 1) {
      const w = words[n];
      const long = /^(--[\w-]+)=(.*)$/s.exec(w);
      const short = /^(-[tbFRHB])(=?)(.+)$/s.exec(w);
      const [flag, inline] = long ? [long[1], long[2]] : short ? [short[1], short[3]] : [w, undefined];
      if (flag in PR_TEXT_FLAGS) pr[PR_TEXT_FLAGS[flag]] = inline ?? words[++n] ?? "";
      else if (PR_OTHER_VALUE_FLAGS.has(flag)) { if (inline === undefined) n += 1; }
      else if (/^--fill/.test(flag)) pr.fill = true;
      else if (!/^-/.test(w) && pr.action === "edit" && pr.number === null) pr.number = w;
    }
    if (pr.fill && pr.title !== null && (pr.body !== null || pr.bodyFile !== null)) pr.fill = false;
    // --body "$(cat <<'EOF' ... EOF)": the text gh is given is the heredoc's (FD-012)
    const fromHeredoc = /^\$\(\s*cat\s+<<-?\s*(\w+)\s*\)$/.exec(pr.body ?? "");
    if (fromHeredoc && heredocs.has(fromHeredoc[1])) pr.body = heredocs.get(fromHeredoc[1]);
    pr.writesBodyFile = pr.bodyFile !== null && new RegExp(`(>|\\btee\\b|Out-File|Set-Content|Add-Content)[^|;&]*${path.basename(pr.bodyFile).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(rawCommand);
    if (pr.action === "create" || pr.title !== null || pr.body !== null || pr.bodyFile !== null) writes.push(pr);
  }
  return writes;
}

/** True when a command sets CI_LOCAL_SKIP, the pre-push override only a person may use (factory/DECISIONS.md FD-012). */
export function setsLocalCiSkip(rawCommand) {
  if (/SetEnvironmentVariable\s*\(\s*["']CI_LOCAL_SKIP/i.test(rawCommand) || /\$env:CI_LOCAL_SKIP\s*=/i.test(rawCommand)) return true;
  const SETTERS = new Set(["export", "set", "setx", "declare", "typeset", "local", "readonly", "set-item", "new-item", "sv", "set-variable"]);
  return [false, true].some((powershell) => programCalls(rawCommand, { powershell }).some(({ program, args, assigns }) =>
    assigns.some((a) => a.startsWith("CI_LOCAL_SKIP=")) || (SETTERS.has(program) && args.some((a) => /^(-\w+\s+)?(env:)?CI_LOCAL_SKIP(=|$)/i.test(a)))));
}

const MARK_REMOVERS = new Set(["unset", "set", "setx", "set-item", "si", "remove-item", "ri", "rm", "del", "clear-item", "cli"]);
const POWERSHELL_MARK = new RegExp(`SetEnvironmentVariable\\s*\\(\\s*["']${AGENT_MARK}|\\$\\{?env:${AGENT_MARK}\\}?\\s*=`, "i");
const NAMES_MARK = new RegExp(`^(?:-\\w+[:\\s])?(?:env:[\\\\/]?(?:${AGENT_MARK}|FACTORY_\\*|\\*)|${AGENT_MARK}(?:=|$))`, "i");

/** True when a command removes the mark on an agent a script launched, or starts an agent with an emptied environment (FD-001 item 9). */
export function dropsAgentMark(rawCommand) {
  return shellTexts(rawCommand).some((text) => POWERSHELL_MARK.test(stripHeredocs(text)) || [false, true].some((powershell) =>
    simpleCommands(stripHeredocs(text), 0, { literalBackslash: powershell }).some(envDropsMark) ||
    programCalls(text, { powershell }).some(({ program, args, assigns }) =>
      assigns.includes(`${AGENT_MARK}=`) || (MARK_REMOVERS.has(program) && args.some((a) => NAMES_MARK.test(a))) || (program === "export" && args.includes("-n") && args.includes(AGENT_MARK)))));
}

function envDropsMark(words) {
  const at = words.findIndex((w) => /(^|[\\/])env(\.exe)?$/i.test(w));
  if (at === -1) return false;
  const rest = words.slice(at + 1);
  if (rest.some((w, i) => w === `-u${AGENT_MARK}` || w === `--unset=${AGENT_MARK}` || (/^(-u|--unset)$/.test(w) && rest[i + 1] === AGENT_MARK))) return true;
  return rest.some((w) => /^(-i|-|--ignore-environment)$/.test(w)) && rest.some((w) => /(^|[\\/])(claude|codex)(\.\w+)?$/i.test(w));
}

const GIT_OUTPUT_COMMANDS = new Set(["diff", "show", "log", "format-patch", "range-diff", "whatchanged", "diff-tree", "diff-index", "diff-files"]);
const GIT_VALUE_OPTIONS = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--exec-path", "--config-env"]);

/**
 * True when a command that runs `git diff|show|log ...` could write a file: with `--output`, read the way the shell
 * will after quotes and backslashes are removed (merge-rule.mjs), so `"--output=x"` or `--out\put` counts; with a
 * `$` or backtick expansion, which could become `--output`; or with a redirect to anything but a descriptor or the
 * null device. Refusing an expansion the shell would make harmless costs the agent a rewrite, not the rule.
 */
export function writesGitOutput(rawCommand) {
  return rawSegments(stripHeredocs(rawCommand)).some(segmentWritesGitOutput);
}

function segmentWritesGitOutput(segment) {
  const words = simpleCommands(segment)[0] ?? [];
  const at = words.findIndex((w) => /(^|[\\/])git(\.exe)?$/i.test(w));
  if (at === -1) return false;
  let i = at + 1;
  while (i < words.length && words[i].startsWith("-")) i += GIT_VALUE_OPTIONS.has(words[i]) ? 2 : 1;
  if (!GIT_OUTPUT_COMMANDS.has(words[i])) return false;
  const end = words.indexOf("--", i + 1);
  if (words.slice(i + 1, end === -1 ? undefined : end).some((w) => /^--output(=|$)/.test(w))) return true;
  const options = segment.split(/\s--(?=\s|$)/)[0];
  if (/[$`]/.test(options)) return true;
  for (const m of stripQuoted(segment).matchAll(/\d*>>?\|?\s*(&\d|[^\s;&|()<>]*)/g)) {
    if (!/^(&\d|\/dev\/null|nul)$/i.test(m[1])) return true;
  }
  return false;
}

function rawSegments(command, depth = 0) {
  const segments = [];
  let current = "";
  const flush = () => { if (current.trim()) segments.push(current.trim()); current = ""; };
  for (let i = 0; i < command.length; i++) {
    const ch = command[i];
    if (ch === "'") {
      const end = command.indexOf("'", i + 1);
      const stop = end === -1 ? command.length : end;
      current += command.slice(i, stop + 1); i = stop;
    } else if (ch === "\\" && i + 1 < command.length) {
      current += command.slice(i, i + 2); i++;
    } else if ((ch === "$" && command[i + 1] === "(") || ch === "`" || ch === "(") {
      const open = ch === "$" ? i + 1 : i;
      const close = ch === "`" ? command.indexOf("`", i + 1) : matchingParen(command, open);
      const stop = close === -1 ? command.length : close;
      const body = command.slice(open + 1, stop);
      if (depth < 4) segments.push(...rawSegments(body, depth + 1));
      if (ch === "(") flush();
      else current += command.slice(i, stop + 1);
      i = stop;
    } else if (ch === '"') {
      let j = i + 1;
      for (; j < command.length && command[j] !== '"'; j++) {
        if (command[j] === "\\") { j++; continue; }
        if ((command[j] === "$" && command[j + 1] === "(") || command[j] === "`") {
          const open = command[j] === "$" ? j + 1 : j;
          const close = command[j] === "`" ? command.indexOf("`", j + 1) : matchingParen(command, open);
          const stop = close === -1 ? command.length : close;
          if (depth < 4) segments.push(...rawSegments(command.slice(open + 1, stop), depth + 1));
          j = stop;
        }
      }
      current += command.slice(i, j + 1); i = j;
    } else if (ch === "&" && (current.endsWith(">") || command[i + 1] === ">")) {
      current += ch;
    } else if (";&|\n".includes(ch)) {
      flush();
    } else {
      current += ch;
    }
  }
  flush();
  return segments;
}

function matchingParen(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "'") { const end = text.indexOf("'", i + 1); if (end === -1) return -1; i = end; continue; }
    if (text[i] === "\\") { i++; continue; }
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth === 0) return i;
  }
  return -1;
}

const WRITE_VERBS = /^(tee|sed|perl|cp|mv|rm|truncate|touch|dd|install|Set-Content|Add-Content|Out-File|New-Item|Copy-Item|Move-Item|Remove-Item|Clear-Content|sc|ac|cpi|mi|ri|del|copy|move)$/i;

/** The paths a shell command writes: redirect targets, and the arguments of file-writing commands. */
export function writeTargets(rawCommand) {
  const quoted = [];
  const command = stripHeredocs(rawCommand).replace(/"((?:[^"\\]|\\.)*)"|'([^']*)'/g, (_, a, b) => {
    quoted.push(a ?? b);
    return `\u0001${quoted.length - 1}\u0001`;
  });
  const unquote = (w) => w.replace(/\u0001(\d+)\u0001/g, (_, i) => quoted[Number(i)]);
  const targets = new Set();
  for (const m of command.matchAll(/(?:^|[^0-9&<>=-])>{1,2}\s*([^\s|;&<>]+)/g)) targets.add(unquote(m[1]));
  for (const segment of command.split(/\|\||&&|[|;\n]/)) {
    const words = segment.trim().split(/\s+/).filter(Boolean);
    while (words.length && /^\w+=/.test(words[0])) words.shift();
    if (!words.length || !WRITE_VERBS.test(words[0])) continue;
    if (/^sed$/i.test(words[0]) && !words.some((w) => /^-[a-zA-Z]*i/.test(w) || w === "--in-place")) continue;
    if (/^perl$/i.test(words[0]) && !words.some((w) => /^-[a-zA-Z]*i/.test(w))) continue;
    for (const w of words.slice(1)) {
      const v = unquote(w.replace(/^of=/, ""));
      if (!v.startsWith("-") && /[\\/.]/.test(v)) targets.add(v);
    }
  }
  return [...targets].filter((t) => t !== "/dev/null" && !/^\$null$/i.test(t));
}

export const GENERATED = [
  ["docs/product/TRACEABILITY.md", "python3 -I tools/build_views.py"],
  ["docs/product/TASKS.md", "python3 -I tools/build_views.py"],
  ["docs/process/current-status.md", "python3 -I tools/build_views.py"],
  ["docs/process/rule-register.md", "python3 -I tools/build_views.py"],
  ["docs/testing/QUALITY_GATES.md", "python3 -I tools/build_views.py"],
];

const RULES_CHANGE = "This changes the rules every agent session runs under. A human makes or approves this change.";

/**
 * The repository-relative, lower-case form of a path, or null when it is outside the repository. Absolute
 * paths, `.` and `..` segments, backslashes and letter case all reach the same file, so they are all
 * folded before a rule compares names (Windows and macOS file systems ignore case).
 */
export function canonicalPath(file, root = ROOT) {
  let raw = String(file).trim().replace(/^["']|["']$/g, "").replaceAll("\\", "/");
  if (!raw) return null;
  const top = String(root).replaceAll("\\", "/");
  raw = raw.replace(/^[/]{2}[?.][/]UNC[/]/i, "//");
  raw = raw.replace(/^[/]{2}[?.][/]/, "");
  raw = raw.replace(/^[/]{2}[^/]+[/]([A-Za-z])\$[/]/, "$1:/");
  if (/^[A-Za-z]:[/]/.test(top)) raw = raw.replace(/^[/]([A-Za-z])([/]|$)/, "$1:/");
  raw = raw.replace(/^[A-Za-z]:(?![/])/, "");
  if (/^[A-Za-z]:[/]/.test(top) && /^[/](?![/])/.test(raw)) raw = top.slice(0, 2) + raw;
  raw = raw.split("/").map((s) => (s === "." || s === ".." ? s : s.replace(/[. ]+$/, ""))).join("/");
  const absolute = raw.startsWith("/") || /^[A-Za-z]:[/]/.test(raw);
  const relative = absolute ? path.posix.relative(top.toLowerCase(), raw.toLowerCase()) : raw;
  const p = path.posix.normalize(relative).replace(/^(\.\/)+/, "");
  if (p === ".." || p.startsWith("../") || path.isAbsolute(p) || /^[A-Za-z]:/.test(p)) return null;
  return p === "." ? "" : p.toLowerCase();
}

/** Decides whether a file may be written. `file` is repository-relative or absolute. */
export function decidePath(file, root = ROOT) {
  // checked before the repository test below: run records live in the main checkout, outside a worktree's root (FD-001 item 9)
  if (RUN_RECORDS.test(path.posix.normalize(String(file).replaceAll("\\", "/")))) return deny(RECORDS_CHANGE);
  const p = canonicalPath(file, root);
  if (p === null) return null;
  for (const [file, command] of GENERATED) {
    if (p === file.toLowerCase()) return deny(`${file} is generated. Change its source and run: ${command}`);
  }
  if (p === "tools/test-quality-baseline.json") {
    return deny("The test-quality baseline is written by the ratchet only: node tools/check-test-quality.mjs --write-baseline (it refuses increases).");
  }
  if (p === "pnpm-lock.yaml") return deny("The lockfile is written by pnpm. Edit package.json and run pnpm install.");
  if (/^\.env(\.|$)/.test(p) && p !== ".env.example") {
    return deny("Environment files hold secrets and are never edited by an agent. Document the setting in .env.example.");
  }
  if (p === ".git" || p.startsWith(".git/")) return deny("Files inside .git hold the repository's configuration and hooks setting. Use git commands.");
  if (p === ".claude/settings.local.json") return deny("Local harness settings can switch the guard off. Only a human edits them.");
  if (p.startsWith(".githooks/")) return ask("Git hooks enforce the gates for every contributor.");
  if (p === "agents.md") return ask("AGENTS.md is the root contract. A human edits its stage section.");
  if (p.startsWith("tools/agent-guard/") || p.startsWith("tests/agent-guard/")) return ask(RULES_CHANGE);
  if (p === ".claude/settings.json" || p.startsWith(".claude/hooks/")) return ask(RULES_CHANGE);
  if (p.startsWith(".codex/") || p === ".agents/hooks.json" || p.startsWith(".agents/plugins/")) return ask(RULES_CHANGE);
  if (p.startsWith(".github/workflows/") || p.startsWith(".github/rulesets/") || p === ".github/codeowners") {
    return ask("CI workflows, rulesets and code owners are the enforcement boundary. A human approves changes to them.");
  }
  return null;
}

/** The files an apply_patch envelope (Codex) adds, updates, deletes or moves to. */
export function patchTargets(patch) {
  return [...String(patch).matchAll(/^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/gm)].map((m) => m[1].trim());
}

/** The strictest decision of several: deny beats ask beats allow. */
export function strictest(decisions) {
  return decisions.find((d) => d?.decision === "deny") ?? decisions.find((d) => d?.decision === "ask") ?? null;
}
