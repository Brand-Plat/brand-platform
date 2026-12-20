import path from "node:path";
import { fileURLToPath } from "node:url";
import { mergesPullRequest, simpleCommands } from "./merge-rule.mjs";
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

/** Decides whether a shell command (bash or PowerShell) may run. */
export function decideCommand(rawCommand) {
  const command = stripHeredocs(rawCommand);
  const bare = stripQuoted(command);
  // git accepts any unambiguous prefix of a long option, so --no-veri is --no-verify.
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
    // Reading the setting is allowed: `git config core.hooksPath`, `--get`, `get`. Anything that writes is not.
    const before = m[1], after = m[2].trim();
    const writes = after !== "" || /--(?:unset|replace-all|add|rename-section|remove-section|edit)\b|\b(?:set|unset)\s/.test(before);
    if (writes) return deny("core.hooksPath points git at .githooks. Do not change it.");
  }
  if (/\bgit\b[^|;&\n]*\bpush\b[^|;&\n]*(\s--force(?!-with-lease)\b|\s-[a-zA-Z]*f[a-zA-Z]*(\s|$)|\s\+\S)/.test(bare)) {
    return deny("Force-push rewrites shared history. Use a new commit, or ask the repository owner.");
  }
  // the factory's judges may run git diff, show and log to read a change; --output would let them write a file
  if (writesGitOutput(rawCommand)) {
    return deny("This would write git's output to a file (--output, a redirect, or a $ or backtick expansion that could become either). Read the output instead; a judging stage changes nothing.");
  }
  // No agent merges or approves a pull request, dispatches a workflow, answers founder_plan, or reads or switches the GitHub login
  // (docs/process/ENGINEERING_WORKFLOW.md section 4, factory/DECISIONS.md).
  let merges = true; // the rule fails closed if it cannot read the command
  try { merges = mergesPullRequest(rawCommand); } catch { /* refuse */ }
  if (merges) {
    return deny("No agent merges or approves a pull request, dispatches a workflow, answers the founder's plan gate, or reads or switches the GitHub login; the founder or the factory's merge stage does (factory/DECISIONS.md). Leave it ready for review.");
  }
  // the Read deny rules in .claude/settings.json cover the Read tool only; a shell command that names a credential store
  // is refused here (docs: securing coding agents, "remove standing secrets")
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

// git commands that print a diff or history and take --output, which writes that output to a file.
const GIT_OUTPUT_COMMANDS = new Set(["diff", "show", "log", "format-patch", "range-diff", "whatchanged", "diff-tree", "diff-index", "diff-files"]);
// git's global options that take a separate value, skipped to find the subcommand
const GIT_VALUE_OPTIONS = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--exec-path", "--config-env"]);

/**
 * True when a command that runs `git diff|show|log ...` could write a file: with `--output`, read the way the shell
 * will after quotes and backslashes are removed (merge-rule.mjs), so `"--output=x"` or `--out\put` counts; with a
 * `$` or backtick expansion, which could become `--output`; or with a redirect to anything but a descriptor or the
 * null device. Refusing an expansion the shell would make harmless costs the agent a rewrite, not the rule.
 */
export function writesGitOutput(rawCommand) {
  // a command nested too deep to read is refused by the merge rule, which runs after this one
  return rawSegments(stripHeredocs(rawCommand)).some(segmentWritesGitOutput);
}

/** Whether one simple command, as written, is a git output command that could write a file. */
function segmentWritesGitOutput(segment) {
  const words = simpleCommands(segment)[0] ?? [];
  const at = words.findIndex((w) => /(^|[\\/])git(\.exe)?$/i.test(w));
  if (at === -1) return false;
  let i = at + 1;
  while (i < words.length && words[i].startsWith("-")) i += GIT_VALUE_OPTIONS.has(words[i]) ? 2 : 1;
  if (!GIT_OUTPUT_COMMANDS.has(words[i])) return false;
  const end = words.indexOf("--", i + 1);
  if (words.slice(i + 1, end === -1 ? undefined : end).some((w) => /^--output(=|$)/.test(w))) return true;
  // the shell expands $(...), `...`, ${...} and $VAR before git sees them, so one among the options can become
  // --output; after a bare -- git reads every word as a path, so an expansion there cannot
  const options = segment.split(/\s--(?=\s|$)/)[0];
  if (/[$`]/.test(options)) return true;
  // a redirect writes the output to a file just as --output does; to a descriptor or the null device it does not
  for (const m of stripQuoted(segment).matchAll(/\d*>>?\|?\s*(&\d|[^\s;&|()<>]*)/g)) {
    if (!/^(&\d|\/dev\/null|nul)$/i.test(m[1])) return true;
  }
  return false;
}

/**
 * The simple commands of a shell command as written (not expanded): split at separators outside quotes, with the
 * body of every $(...), `...` and (...) subshell split the same way, so each git command is judged by its own text.
 */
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
      if (ch === "(") flush(); // a subshell is a command of its own
      else current += command.slice(i, stop + 1); // a substitution stays part of the word it is in
      i = stop;
    } else if (ch === '"') {
      // a double-quoted word may hold substitutions: keep the word, and read their bodies too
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
      current += ch; // part of a redirect (2>&1, &>file), not a separator
    } else if (";&|\n".includes(ch)) {
      flush();
    } else {
      current += ch;
    }
  }
  flush();
  return segments;
}

/** The index of the parenthesis that closes the one at `open`, or -1. */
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

// Commands that write the files named in their arguments. A guardrail, not a parser: `python -c` and
// similar can still write anything, which the generated-file freshness checks in CI catch.
const WRITE_VERBS = /^(tee|sed|perl|cp|mv|rm|truncate|touch|dd|install|Set-Content|Add-Content|Out-File|New-Item|Copy-Item|Move-Item|Remove-Item|Clear-Content|sc|ac|cpi|mi|ri|del|copy|move)$/i;

/** The paths a shell command writes: redirect targets, and the arguments of file-writing commands. */
export function writeTargets(rawCommand) {
  // Quoted strings become placeholders, so a ">" inside a message is not a redirect and a quoted path
  // is still one word.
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
  ["docs/product/TRACEABILITY.md", "python3 -I tools/trace_seed.py"],
  ["docs/product/TASKS.md", "python3 -I tools/tasks/render.py"],
  ["docs/process/current-status.md", "python3 -I tools/tasks/render.py"],
  ["docs/process/rule-register.md", "python3 -I tools/check_rules.py --write"],
  ["docs/testing/QUALITY_GATES.md", "python3 -I tools/check_gates.py --write"],
];

const RULES_CHANGE = "This changes the rules every agent session runs under. A human makes or approves this change.";

/**
 * The repository-relative, lower-case form of a path, or null when it is outside the repository. Absolute
 * paths, `.` and `..` segments, backslashes and letter case all reach the same file, so they are all
 * folded before a rule compares names (Windows and macOS file systems ignore case).
 */
export function canonicalPath(file, root = ROOT) {
  // backslashes first: on Linux and macOS path functions do not treat "\\" as a separator
  let raw = String(file).trim().replace(/^["']|["']$/g, "").replaceAll("\\", "/");
  if (!raw) return null;
  const top = String(root).replaceAll("\\", "/");
  // Forms Windows resolves to the same file: device prefixes (\\?\ and \\.\), administrative shares on any
  // host, Git Bash drive folders such as /c, a drive letter with no slash (relative to that drive), and names
  // ending in dots or spaces, which Windows drops.
  raw = raw.replace(/^[/]{2}[?.][/]UNC[/]/i, "//");
  raw = raw.replace(/^[/]{2}[?.][/]/, "");
  raw = raw.replace(/^[/]{2}[^/]+[/]([A-Za-z])\$[/]/, "$1:/");
  if (/^[A-Za-z]:[/]/.test(top)) raw = raw.replace(/^[/]([A-Za-z])([/]|$)/, "$1:/");
  raw = raw.replace(/^[A-Za-z]:(?![/])/, "");
  // a rooted path with no drive is on the drive of the repository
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
