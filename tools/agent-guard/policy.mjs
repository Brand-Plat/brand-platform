// The one guard policy for every agent harness (Claude Code, Codex, Antigravity). Pure functions only:
// tools/agent-guard/hook.mjs turns each harness's event into a call here and the answer into that
// harness's output. Hooks are a guardrail, not the boundary: required CI checks and the rulesets on main
// are (docs/process/AGENT_OPERATING_MANUAL.md, "Enforcement").
//
// A decision is null (allow), { decision: "ask", reason } or { decision: "deny", reason }.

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
  // The founder merges (docs/process/ENGINEERING_WORKFLOW.md section 4); an agent never merges its own work.
  if (mergesPullRequest(command)) {
    return deny("The founder merges pull requests; an agent does not. Leave it ready for review.");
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

/**
 * Does a shell segment run a pull-request merge? Only the program a segment starts counts, so a commit
 * message that mentions a merge command is fine. Quote characters are dropped (not their content), so
 * `gh pr 'merge'` is still a merge.
 */
export function mergesPullRequest(rawCommand) {
  for (const segment of stripHeredocs(rawCommand).split(/\|\||&&|[|;\n]/)) {
    const words = segment.replace(/["']/g, "").trim().split(/\s+/).filter(Boolean);
    while (words.length && (/^\w+=/.test(words[0]) || words[0] === "&")) words.shift();
    const program = (words[0] || "").replace(/^.*[\\/]/, "").replace(/\.exe$/i, "").toLowerCase();
    const rest = words.slice(1).join(" ");
    const put = /(?:^|\s)(?:-X\s*|--method[\s=]+|--request[\s=]+)PUT\b/i.test(rest);
    const mergePath = /\/pulls\/[^/\s]+\/merge\b/.test(rest);
    if (program === "gh") {
      if (/(?:^|\s)pr\s+merge\b/.test(rest)) return true;
      if (/(?:^|\s)api\b/.test(rest) && ((mergePath && put) || /mergePullRequest|enablePullRequestAutoMerge/.test(rest))) return true;
    }
    if ((program === "curl" || program === "invoke-restmethod" || program === "invoke-webrequest" || program === "irm" || program === "iwr") && mergePath && put) return true;
    if ((program === "invoke-restmethod" || program === "irm") && mergePath && /-Method\s+Put\b/i.test(rest)) return true;
  }
  return false;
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

/** Decides whether a file may be written. `relativePath` is relative to the repository root. */
export function decidePath(relativePath) {
  const p = relativePath.replaceAll("\\", "/").replace(/^\.\//, "");
  for (const [file, command] of GENERATED) {
    if (p === file) return deny(`${file} is generated. Change its source and run: ${command}`);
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
  if (p === "AGENTS.md") return ask("AGENTS.md is the root contract. A human edits its stage section.");
  if (p.startsWith("tools/agent-guard/") || p.startsWith("tests/agent-guard/")) return ask(RULES_CHANGE);
  if (p === ".claude/settings.json" || p.startsWith(".claude/hooks/")) return ask(RULES_CHANGE);
  if (p.startsWith(".codex/") || p === ".agents/hooks.json" || p.startsWith(".agents/plugins/")) return ask(RULES_CHANGE);
  if (p.startsWith(".github/workflows/") || p.startsWith(".github/rulesets/") || p === ".github/CODEOWNERS") {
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
