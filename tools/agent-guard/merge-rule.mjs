// Does a shell command land a pull request? No agent merges or approves one, dispatches a workflow (which starts
// the factory's merge, factory/DECISIONS.md), answers the founder's plan gate, or reads or switches the GitHub
// login that could (docs/process/ENGINEERING_WORKFLOW.md section 4, factory/DECISIONS.md): only the founder and the factory's
// merge stage, which is the runtime's code, do. The command is split the way a shell would:
// quotes are respected, so text inside a commit message or a PR title is an argument, not a command.
// Command substitution ($(...) and backticks, also inside double quotes), subshells, wrappers such
// as sudo or env, and `bash -c` / `pwsh -Command` payloads are unwrapped and checked too.
// When in doubt it says yes: a false refusal costs a question, a missed merge costs the rule.

const SEPARATORS = new Set([";", "&", "|", "(", ")", "\n"]);
const WRAPPERS = new Set(["sudo", "env", "command", "builtin", "exec", "time", "nohup", "nice", "xargs", "doas", "call", "start", "&", ".", "stdbuf", "chrt", "ionice", "setsid", "unbuffer", "caffeinate", "{", "}", "!", "if", "then", "else", "do", "while", "until"]);
const SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh", "fish", "pwsh", "powershell", "cmd"]);
const HTTP = new Set(["curl", "wget", "http", "https", "invoke-restmethod", "invoke-webrequest", "irm", "iwr"]);

/** Splits a command into simple commands (arrays of words, quotes removed), plus nested commands. */
export function simpleCommands(input, depth = 0) {
  const commands = [];
  const nested = [];
  let words = [], word = "", inWord = false;
  const endWord = () => { if (inWord) words.push(word); word = ""; inWord = false; };
  const endCommand = () => { endWord(); if (words.length) commands.push(words); words = []; };
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === "'") {
      const end = input.indexOf("'", i + 1);
      const stop = end === -1 ? input.length : end;
      word += input.slice(i + 1, stop); inWord = true; i = stop;
    } else if (ch === '"') {
      let j = i + 1;
      for (; j < input.length && input[j] !== '"'; j++) {
        if (input[j] === "\\" && j + 1 < input.length) { word += input[++j]; continue; }
        if (input[j] === "$" && input[j + 1] === "(") {
          const close = matching(input, j + 1);
          nested.push(input.slice(j + 2, close)); word += input.slice(j, close + 1); j = close; continue;
        }
        if (input[j] === "`") {
          const close = input.indexOf("`", j + 1);
          const stop = close === -1 ? input.length : close;
          nested.push(input.slice(j + 1, stop)); j = stop; continue;
        }
        word += input[j];
      }
      inWord = true; i = j;
    } else if (ch === "\\" && i + 1 < input.length) {
      word += input[++i]; inWord = true;
    } else if (ch === "$" && input[i + 1] === "(") {
      const close = matching(input, i + 1);
      nested.push(input.slice(i + 2, close)); i = close; inWord = true;
    } else if (ch === "`") {
      const close = input.indexOf("`", i + 1);
      const stop = close === -1 ? input.length : close;
      nested.push(input.slice(i + 1, stop)); i = stop;
    } else if (SEPARATORS.has(ch)) {
      endCommand();
    } else if (/\s/.test(ch)) {
      endWord();
    } else {
      word += ch; inWord = true;
    }
  }
  endCommand();
  if (depth < 4) for (const n of nested) commands.push(...simpleCommands(n, depth + 1));
  else if (nested.length) commands.push(STDIN_TOO_DEEP);
  return commands;
}

function matching(s, open) {
  let level = 0;
  for (let k = open; k < s.length; k++) {
    if (s[k] === "(") level++;
    else if (s[k] === ")" && --level === 0) return k;
  }
  return s.length;
}

const programName = (w) => w.replace(/^.*[\\/]/, "").replace(/\.exe$/i, "").toLowerCase();

/** PowerShell accepts any unambiguous prefix of a parameter name, and -Name:value. */
function psMethodIsPut(words) {
  for (let k = 0; k < words.length; k++) {
    const m = /^-me(?:t(?:h(?:o(?:d)?)?)?)?(?::(.*))?$/i.exec(words[k]);
    if (m && /^put$/i.test(m[1] ?? words[k + 1] ?? "")) return true;
  }
  return false;
}

// The wrapper flags that take a value as the next word (sudo -u me, nice -n 10, xargs -n 1). Any other
// flag is skipped alone, so `sudo -E gh ...` and `xargs -r gh ...` still reach gh.
const WRAPPER_VALUE_FLAGS = {
  sudo: /^-(u|g|h|p|C|D|r|t|U|T)$/, doas: /^-(u|C)$/, nice: /^-n$/, env: /^-(u|C|S)$/,
  xargs: /^-(n|L|P|I|s|d|E|a)$/, ionice: /^-(c|n|p)$/, chrt: /^-p$/,
};
const EVALUATORS = new Set(["eval", "iex", "invoke-expression", "start-process", "saps", "source", "function"]);
const POSIX_SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh", "fish"]);
const STDIN_TOO_DEEP = ["__too_deep__"];

const isPut = (args) => args.some((a, k) =>
  (/^(-X|--method|--request)$/i.test(a) && /^put$/i.test(args[k + 1] ?? "")) || /^(-XPUT|-X=PUT|--method=PUT|--request=PUT)$/i.test(a));

// A review call that writes: a method other than GET, a field, a data flag or a body read from a file.
// gh and curl use the last method given, so only that one decides whether the call is a GET
const lastMethod = (args) => {
  let method = "";
  args.forEach((a, k) => {
    if (/^(-X|--method|--request)$/i.test(a)) method = args[k + 1] ?? "";
    else if (/^(-X|--method=|--request=)\w+$/i.test(a)) method = a.replace(/^(-X|--method=|--request=)/i, "");
  });
  return method;
};
const writes = (args) => !/^get$/i.test(lastMethod(args)) && args.some((a, k) =>
  (/^(-X|--method|--request)$/i.test(a) && !/^get$/i.test(args[k + 1] ?? "")) || /^(-X|--method=|--request=)(?!GET$)\w+$/i.test(a) ||
  /^(-f|-F|--field|--raw-field|--input|-d|--data|--data-raw|--data-binary|--json|-Body)$/i.test(a) || /^(-f|-F|--field|--raw-field|-d|--data)=?.+/.test(a) || /=@/.test(a));
// It approves unless its event is given literally as a comment or a change request, and nothing in it says approve.
const approvingReview = (args, text) =>
  /\/pulls\/[^/\s]+\/reviews\b/.test(text) && (/event["']?\s*[=:]\s*["']?approve/i.test(text) || writes(args)) && (/event["']?\s*[=:]\s*["']?approve|\$|=@|--input/i.test(text) || !/\bevent["']?\s*[=:]\s*["']?(COMMENT|REQUEST_CHANGES)\b/.test(text));

/** The payload a shell runs from its arguments: "inspect" (text), "encoded", "stdin" or null (a script file). */
function shellPayload(program, args) {
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (POSIX_SHELLS.has(program) && /^-[a-zA-Z]*c[a-zA-Z]*$/.test(a)) return { kind: "inspect", text: args.slice(k + 1).join(" ") };
    if (program === "cmd" && /^\/[ck]$/i.test(a)) return { kind: "inspect", text: args.slice(k + 1).join(" ") };
    if (program === "pwsh" || program === "powershell") {
      if (/^-(e|ec|en|enc|enco|encod|encode|encoded|encodedc\w*)$/i.test(a)) return { kind: "encoded" };
      if (/^-(c|co|com|comm|comma|comman|command)$/i.test(a)) return { kind: "inspect", text: args.slice(k + 1).join(" ") };
    }
    if (/^\d*[<>]+&?$/.test(a)) { k++; continue; } // a redirection whose target is the next word (<<< "text", < file)
    if (/^\d*[<>]/.test(a)) continue; // redirections, including here-strings and heredoc markers
    if (!/^-/.test(a)) return null; // a script file
  }
  return { kind: "stdin" };
}

function mergesIn(words, depth, ctx) {
  if (words === STDIN_TOO_DEEP) return true; // nested too deep to inspect: refuse
  for (;;) {
    while (words.length && (/^\w+=/.test(words[0]) || /^\d*[<>]/.test(words[0]))) words = words.slice(1);
    const name = words.length ? programName(words[0]) : "";
    if (name === "timeout") { // timeout [flags] DURATION command
      words = words.slice(1);
      while (words.length && /^-/.test(words[0])) words = words.slice(/^-(s|k)$/.test(words[0]) ? 2 : 1);
      words = words.slice(1);
      continue;
    }
    if (!WRAPPERS.has(name)) break;
    words = words.slice(1);
    const takesValue = WRAPPER_VALUE_FLAGS[name];
    while (words.length && /^-/.test(words[0])) words = words.slice(takesValue?.test(words[0]) ? 2 : 1);
  }
  if (!words.length) return false;
  const program = programName(words[0]);
  const args = words.slice(1);
  const nested = (text) => depth >= 4 || mergesPullRequest(text, depth + 1);
  if (EVALUATORS.has(program)) {
    const k = program === "function" ? args.indexOf("{") : -1;
    const rest = program === "function" ? args.slice(k + 1) : args.flatMap((a) => a.split(",")).filter((a) => !/^-(FilePath|ArgumentList|NoNewWindow|Wait|PassThru|Verb|WorkingDirectory)$/i.test(a));
    return nested(rest.join(" "));
  }
  if (SHELLS.has(program)) {
    const payload = shellPayload(program, args);
    if (!payload) return false;
    if (payload.kind === "encoded") return true; // an encoded payload cannot be inspected
    if (payload.kind === "inspect") return nested(payload.text);
    ctx.stdinShell = true; // reads commands from a pipe, heredoc or here-string: checked by the caller
    return false;
  }
  const text = args.join(" ");
  const mergePath = /\/pulls\/[^/\s]+\/merge\/?(?:[?#\s]|$)/.test(text);
  // an approving review through the REST API (event=APPROVE) or GraphQL
  const approves = approvingReview(args, text) || /addPullRequestReview|submitPullRequestReview/.test(text);
  // dispatching a workflow starts the factory's merge (factory/DECISIONS.md); answering founder_plan is the founder's
  if (/\/actions\/workflows\/[^/\s]+\/dispatches\b/.test(text) && (program !== "gh" || writes(args))) return true;
  // a factory run reaches the merge stage, which dispatches the merge: no agent a run launches starts one (FD-001 items 5 and 9); doctor only reads
  const FACTORY_ACTIONS = ["run", "approve", "revise"];
  if (["pnpm", "npm", "npx", "yarn"].includes(program)) {
    const f = args.indexOf("factory");
    if (f !== -1 && FACTORY_ACTIONS.includes(args[f + 1])) return true;
    if (/(^|[\s\\/])run\.mjs\s+(run|approve|revise)\b/.test(text)) return true;
  }
  // any script named run.mjs, wherever it is run from and whatever node flags come first
  if (program === "node" && args.some((a, i) => /(^|[\\/])run\.mjs$/.test(a) && FACTORY_ACTIONS.includes(args[i + 1]))) return true;
  if (program === "gh") {
    if (args.includes("workflow") && args[args.indexOf("workflow") + 1] === "run") return true;
    if (args.includes("run") && args[args.indexOf("run") + 1] === "rerun") return true;
    const p = args.indexOf("pr");
    if (p !== -1) {
      let k = p + 1;
      while (k < args.length && /^-/.test(args[k])) k += /^(-R|--repo)$/.test(args[k]) ? 2 : 1;
      if (args[k] === "merge") return true;
      // gh pr review --approve, -a, or a flag held in a variable
      if (args[k] === "review" && args.slice(k + 1).some((a) => /^--approve(=|$)/.test(a) || /^-[a-zA-Z]*a[a-zA-Z]*$/.test(a) || /\$/.test(a))) return true;
    }
    const a = args.indexOf("auth");
    if (a !== -1) {
      let k = a + 1;
      while (k < args.length && /^-/.test(args[k])) k += /^(-h|--hostname|-u|--user)$/.test(args[k]) ? 2 : 1;
      // printing a token, or changing which account gh acts as; plain status stays allowed
      if (["token", "switch", "login", "refresh", "git-credential"].includes(args[k]) || /\$/.test(args[k] ?? "")) return true;
      if (args[k] === "status" && args.slice(k + 1).some((x) => /^(-t|--show-token)(=|$)/.test(x) || /^-[a-zA-Z]*t[a-zA-Z]*$/.test(x))) return true;
    }
    if (args.includes("api") && approves) return true;
    // an alias can hide any command, so an agent sets none; reading the stored token through gh config is refused
    if (args[0] === "alias" && (args[1] === "set" || args[1] === "import" || /\bmerge\b/.test(text))) return true;
    if (args[0] === "config" && args[1] === "get" && /token/i.test(args.slice(2).join(" "))) return true;
    if (args.includes("api")) {
      const put = isPut(args) || args.some((a, k) => /^(-X|--method)$/i.test(a) && /\$/.test(args[k + 1] ?? "")); // a method in a variable
      if (put && (mergePath || args.some((a) => a.includes("$")))) return true; // a path in a variable may be the merge path
      if (/mergePullRequest|enablePullRequestAutoMerge/.test(text)) return true;
      if (args.includes("graphql") && args.some((a, k) => /^query=@/.test(a) || a === "--input" || /^query=\$/.test(a))) return true; // a query read from a file or a variable
    }
    return false;
  }
  if (HTTP.has(program) && approves) return true;
  // git's credential helper prints the stored token; git -c credential.helper=... fetch uses it without printing it
  if (program === "git") {
    // git [any global options] credential fill|approve, or the credential manager asked for a secret
    const c = args.findIndex((x, i) => (x === "credential" || x === "credential-manager") && ["fill", "approve", "get", "store"].includes(args[i + 1]));
    if (c !== -1) return true;
  }
  if (program === "git-credential-manager" && ["get", "fill", "store"].includes(args[0])) return true;
  if (HTTP.has(program) && mergePath) return isPut(args) || psMethodIsPut(args) || ((program === "http" || program === "https") && /^put$/i.test(args[0] ?? ""));
  return false;
}

const HEREDOC = /<<-?\s*(['"]?)(\w+)\1([^\n]*)\n([\s\S]*?)\n\s*\2(?=\n|$)/g;

/** The $( ) and backtick substitutions in text, which bash runs inside an unquoted heredoc body. */
function substitutions(text) {
  const found = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\\") { i++; continue; }
    if (text[i] === "$" && text[i + 1] === "(") { const close = matching(text, i + 1); found.push(text.slice(i + 2, close)); i = close; }
    else if (text[i] === "`") { const close = text.indexOf("`", i + 1); const stop = close === -1 ? text.length : close; found.push(text.slice(i + 1, stop)); i = stop; }
  }
  return found;
}

/**
 * True when the command, as a shell would run it, merges a pull request. A shell that reads commands from
 * stdin also has its heredoc bodies, here-strings and the arguments of piped commands checked as commands.
 * PowerShell treats a backtick as an escape, so the command is also read that way.
 */
export function mergesPullRequest(command, depth = 0) {
  // Heredoc bodies come out first, so a backtick inside one (a code fence) cannot move its terminator.
  const heredocs = [...command.matchAll(HEREDOC)];
  const bodies = heredocs.map((m) => m[4]);
  // An unquoted delimiter means bash runs the body's substitutions, whatever program reads the body.
  if (depth < 4 && heredocs.some((m) => !m[1] && substitutions(m[4]).some((t) => mergesPullRequest(t, depth + 1)))) return true;
  const stripped = command.replace(HEREDOC, "<<$2$3");
  const variants = [stripped];
  if (stripped.includes("`")) variants.push(stripped.replace(/`\r?\n/g, " ").replace(/`(.)/g, "$1"));
  for (const variant of variants) {
    const ctx = { stdinShell: false };
    const commands = simpleCommands(variant, depth);
    if (commands.some((words) => mergesIn(words, depth, ctx))) return true;
    if (ctx.stdinShell && depth < 4) {
      const argTexts = commands.map((w) => w.slice(1).filter((a) => !/^\d*[<>]/.test(a)).join(" "));
      if ([...bodies, ...argTexts].some((t) => mergesPullRequest(t, depth + 1))) return true;
    } else if (ctx.stdinShell) return true;
  }
  return false;
}
