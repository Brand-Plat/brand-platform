// Does a shell command land a pull request? No agent merges or approves one, dispatches a workflow (which starts
// the factory's merge, factory/DECISIONS.md), answers the founder's plan gate, or reads or switches the GitHub
// login that could (docs/process/ENGINEERING_WORKFLOW.md section 4, factory/DECISIONS.md): only the founder and the factory's
// merge stage, which is the runtime's code, do. The command is split the way a shell would:
// quotes are respected, so text inside a commit message or a PR title is an argument, not a command.
// Command substitution ($(...) and backticks, also inside double quotes), subshells, wrappers such
// as sudo or env, and `bash -c` / `pwsh -Command` payloads are unwrapped and checked too.
// When in doubt it says yes: a false refusal costs a question, a missed merge costs the rule.

const SEPARATORS = new Set([";", "&", "|", "(", ")", "\n"]);
const WRAPPERS = new Set(["sudo", "env", "command", "builtin", "exec", "time", "nohup", "nice", "xargs", "doas", "call", "start", "&", ".", "stdbuf", "chrt", "ionice", "setsid", "unbuffer", "caffeinate", "corepack", "{", "}", "!", "if", "then", "else", "do", "while", "until"]);
export const SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh", "fish", "pwsh", "powershell", "cmd"]);
const HTTP = new Set(["curl", "wget", "http", "https", "invoke-restmethod", "invoke-webrequest", "irm", "iwr"]);

/**
 * Splits a command into simple commands (arrays of words, quotes removed), plus nested commands. In a double-quoted
 * string a backslash escapes only $, `, ", \ and a newline, as in bash. `literalBackslash` reads a backslash as an
 * ordinary character, as PowerShell does (factory/DECISIONS.md FD-012).
 */
export function simpleCommands(input, depth = 0, { literalBackslash = false } = {}) {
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
        if (!literalBackslash && input[j] === "\\" && j + 1 < input.length && '$`"\\\n'.includes(input[j + 1])) { word += input[++j]; continue; }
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
    } else if (!literalBackslash && ch === "\\" && i + 1 < input.length) {
      if (input[i + 1] === "\n") { i++; endWord(); continue; }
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
  if (depth < 4) for (const n of nested) commands.push(...simpleCommands(n, depth + 1, { literalBackslash }));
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

const programName = (w) => w.replace(/^.*[\\/]/, "").replace(/\.(exe|cmd|bat|ps1)$/i, "").replace(/^(pnpm|npm|yarn)@.*$/i, "$1").toLowerCase();

export const PACKAGE_RUNNERS = new Set(["pnpm", "npm", "npx", "pnpx", "yarn", "bun", "bunx"]);
/** True when a package runner is told to run a string as a command, as `npx -c` does (FD-001 item 9). */
export const runsString = (args) => args.some((a) => /^(-c|--call|--shell-mode)(=|$)/.test(a));

function psMethodIsPut(words) {
  for (let k = 0; k < words.length; k++) {
    const m = /^-me(?:t(?:h(?:o(?:d)?)?)?)?(?::(.*))?$/i.exec(words[k]);
    if (m && /^put$/i.test(m[1] ?? words[k + 1] ?? "")) return true;
  }
  return false;
}

const WRAPPER_VALUE_FLAGS = {
  sudo: /^-(u|g|h|p|C|D|r|t|U|T)$/, doas: /^-(u|C)$/, nice: /^-n$/, env: /^-(u|C|S)$/,
  xargs: /^-(n|L|P|I|s|d|E|a)$/, ionice: /^-(c|n|p)$/, chrt: /^-p$/,
};
const EVALUATORS = new Set(["eval", "iex", "invoke-expression", "start-process", "saps", "source", "function"]);
const POSIX_SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh", "fish"]);
const STDIN_TOO_DEEP = ["__too_deep__"];

const isPut = (args) => args.some((a, k) =>
  (/^(-X|--method|--request)$/i.test(a) && /^put$/i.test(args[k + 1] ?? "")) || /^(-XPUT|-X=PUT|--method=PUT|--request=PUT)$/i.test(a));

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
const approvingReview = (args, text) =>
  /\/pulls\/[^/\s]+\/reviews\b/.test(text) && (/event["']?\s*[=:]\s*["']?approve/i.test(text) || writes(args)) && (/event["']?\s*[=:]\s*["']?approve|\$|=@|--input/i.test(text) || !/\bevent["']?\s*[=:]\s*["']?(COMMENT|REQUEST_CHANGES)\b/.test(text));

export function shellPayload(program, args) {
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (POSIX_SHELLS.has(program) && /^-[a-zA-Z]*c[a-zA-Z]*$/.test(a)) return { kind: "inspect", text: args.slice(k + 1).join(" ") };
    if (program === "cmd" && /^\/[ck]$/i.test(a)) return { kind: "inspect", text: args.slice(k + 1).join(" ") };
    if (program === "pwsh" || program === "powershell") {
      if (/^-(e|ec|en|enc|enco|encod|encode|encoded|encodedc\w*)$/i.test(a)) return { kind: "encoded" };
      if (/^-(c|co|com|comm|comma|comman|command)$/i.test(a)) return { kind: "inspect", text: args.slice(k + 1).join(" ") };
    }
    if (/^\d*[<>]+&?$/.test(a)) { k++; continue; }
    if (/^\d*[<>]/.test(a)) continue;
    if (!/^-/.test(a)) return null;
  }
  return { kind: "stdin" };
}

/**
 * A simple command with its environment assignments, redirects and wrappers (sudo, env, timeout, nohup...) taken off:
 * { program, args, assigns }, where `assigns` holds every NAME=value that applies to it (factory/DECISIONS.md FD-012).
 */
export function unwrap(words) {
  const assigns = [];
  for (;;) {
    while (words.length && (/^\w+=/.test(words[0]) || /^\d*[<>]/.test(words[0]))) {
      if (/^\w+=/.test(words[0])) assigns.push(words[0]);
      words = words.slice(1);
    }
    const name = words.length ? programName(words[0]) : "";
    if (name === "timeout") {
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
  return { program: words.length ? programName(words[0]) : "", args: words.slice(1), assigns };
}

const CD = new Set(["cd", "chdir", "pushd", "set-location", "sl"]);

/**
 * Every program a command runs, as { program, args, assigns, dir }: wrappers taken off, `bash -c` and `pwsh -Command`
 * payloads and eval opened up, and `dir` where the `cd`s before it lead, so a check can work where the program runs.
 * `powershell` reads backticks as escapes and backslashes as plain characters (factory/DECISIONS.md FD-012).
 */
export function programCalls(command, { powershell = false } = {}, depth = 0, dir = null) {
  let text = command.replace(HEREDOC, "<<$2$3");
  if (powershell) text = text.replace(/`\r?\n/g, " ").replace(/`(.)/g, "$1");
  const out = [];
  for (const words of simpleCommands(text, depth, { literalBackslash: powershell })) {
    if (words === STDIN_TOO_DEEP) continue;
    const call = unwrap(words);
    if (!call.program) continue;
    if (CD.has(call.program)) {
      const to = call.args.find((a) => !/^-/.test(a));
      dir = !to ? dir : dir && !/^([\\/~$]|[A-Za-z]:)/.test(to) ? `${dir}/${to}` : to;
      continue;
    }
    const payload = SHELLS.has(call.program) ? shellPayload(call.program, call.args) : null;
    if (payload?.kind === "inspect" && depth < 4) out.push(...programCalls(payload.text, { powershell: call.program === "pwsh" || call.program === "powershell" }, depth + 1, dir));
    else if (EVALUATORS.has(call.program) && depth < 4) out.push(...programCalls(call.args.join(" "), { powershell }, depth + 1, dir));
    out.push({ ...call, dir });
  }
  return out;
}

function mergesIn(words, depth, ctx, mayStartRun) {
  if (words === STDIN_TOO_DEEP) return true;
  const { program, args } = unwrap(words);
  if (!program) return false;
  const nested = (text) => depth >= 4 || mergesPullRequest(text, { mayStartRun }, depth + 1);
  if (EVALUATORS.has(program)) {
    const k = program === "function" ? args.indexOf("{") : -1;
    const rest = program === "function" ? args.slice(k + 1) : args.flatMap((a) => a.split(",")).filter((a) => !/^-(FilePath|ArgumentList|NoNewWindow|Wait|PassThru|Verb|WorkingDirectory)$/i.test(a));
    return nested(rest.join(" "));
  }
  if (SHELLS.has(program)) {
    const payload = shellPayload(program, args);
    if (!payload) return false;
    if (payload.kind === "encoded") return true;
    if (payload.kind === "inspect") return nested(payload.text);
    ctx.stdinShell = true;
    return false;
  }
  const text = args.join(" ");
  const mergePath = /\/pulls\/[^/\s]+\/merge\/?(?:[?#\s]|$)/.test(text);
  const approves = approvingReview(args, text) || /addPullRequestReview|submitPullRequestReview/.test(text);
  // dispatching a workflow starts the factory's merge (factory/DECISIONS.md); answering founder_plan is the founder's
  if (/\/actions\/workflows\/[^/\s]+\/dispatches\b/.test(text) && (program !== "gh" || writes(args))) return true;
  // a factory run reaches the merge stage, which dispatches the merge: only the founder's own session starts one, and no
  // agent answers founder_plan (FD-001 items 5 and 9); doctor only reads
  const FACTORY_ACTIONS = mayStartRun ? ["approve", "revise"] : ["run", "approve", "revise"];
  // an action the guard cannot read counts as refused: $x, a $(...) left empty, or a task id where a `...` was dropped (FD-001 item 9)
  const refused = (action) => FACTORY_ACTIONS.includes(action) || action === "" || /[$`]|^[A-Z]+\d*-\d+$/.test(action ?? "");
  if (PACKAGE_RUNNERS.has(program) || (program === "node" && args.includes("--run"))) {
    const words = args.filter((a) => a !== "--");
    const f = words.indexOf("factory");
    if (f !== -1 && refused(words[f + 1])) return true;
    // every action, not the first: an allowed run may stand before an approval (FD-001 item 9)
    if ([...text.matchAll(/(?:^|[\s\\/])run\.mjs\s+(run|approve|revise)\b/g)].some((m) => FACTORY_ACTIONS.includes(m[1]))) return true;
    // `npx -c "..."` and `pnpm -c exec "..."` run a string as a command (FD-001 item 9)
    if (runsString(args) && args.some((a) => /\s/.test(a) && nested(a))) return true;
  }
  if (["node", "bun", "deno", "tsx"].includes(program) && args.some((a, i) => /(^|[\\/])run\.mjs$/.test(a) && refused(args[i + 1]))) return true;
  if (program === "gh") {
    if (args.includes("workflow") && args[args.indexOf("workflow") + 1] === "run") return true;
    if (args.includes("run") && args[args.indexOf("run") + 1] === "rerun") return true;
    const p = args.indexOf("pr");
    if (p !== -1) {
      let k = p + 1;
      while (k < args.length && /^-/.test(args[k])) k += /^(-R|--repo)$/.test(args[k]) ? 2 : 1;
      if (args[k] === "merge") return true;
      if (args[k] === "review" && args.slice(k + 1).some((a) => /^--approve(=|$)/.test(a) || /^-[a-zA-Z]*a[a-zA-Z]*$/.test(a) || /\$/.test(a))) return true;
    }
    const a = args.indexOf("auth");
    if (a !== -1) {
      let k = a + 1;
      while (k < args.length && /^-/.test(args[k])) k += /^(-h|--hostname|-u|--user)$/.test(args[k]) ? 2 : 1;
      if (["token", "switch", "login", "refresh", "git-credential"].includes(args[k]) || /\$/.test(args[k] ?? "")) return true;
      if (args[k] === "status" && args.slice(k + 1).some((x) => /^(-t|--show-token)(=|$)/.test(x) || /^-[a-zA-Z]*t[a-zA-Z]*$/.test(x))) return true;
    }
    if (args.includes("api") && approves) return true;
    if (args[0] === "alias" && (args[1] === "set" || args[1] === "import" || /\bmerge\b/.test(text))) return true;
    if (args[0] === "config" && args[1] === "get" && /token/i.test(args.slice(2).join(" "))) return true;
    if (args.includes("api")) {
      const put = isPut(args) || args.some((a, k) => /^(-X|--method)$/i.test(a) && /\$/.test(args[k + 1] ?? ""));
      if (put && (mergePath || args.some((a) => a.includes("$")))) return true;
      if (/mergePullRequest|enablePullRequestAutoMerge/.test(text)) return true;
      if (args.includes("graphql") && args.some((a, k) => /^query=@/.test(a) || a === "--input" || /^query=\$/.test(a))) return true;
    }
    return false;
  }
  if (HTTP.has(program) && approves) return true;
  if (program === "git") {
    const c = args.findIndex((x, i) => (x === "credential" || x === "credential-manager") && ["fill", "approve", "get", "store"].includes(args[i + 1]));
    if (c !== -1) return true;
  }
  if (program === "git-credential-manager" && ["get", "fill", "store"].includes(args[0])) return true;
  if (HTTP.has(program) && mergePath) return isPut(args) || psMethodIsPut(args) || ((program === "http" || program === "https") && /^put$/i.test(args[0] ?? ""));
  return false;
}

export const HEREDOC = /<<-?\s*(['"]?)(\w+)\1([^\n]*)\n([\s\S]*?)\n\s*\2(?=\n|$)/g;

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
 * PowerShell treats a backtick as an escape, so the command is also read that way. Starting a factory run counts,
 * unless `mayStartRun` (FD-001 item 9).
 */
export function mergesPullRequest(command, { mayStartRun = false } = {}, depth = 0) {
  const heredocs = [...command.matchAll(HEREDOC)];
  const bodies = heredocs.map((m) => m[4]);
  const inner = (t) => mergesPullRequest(t, { mayStartRun }, depth + 1);
  if (depth < 4 && heredocs.some((m) => !m[1] && substitutions(m[4]).some(inner))) return true;
  const stripped = command.replace(HEREDOC, "<<$2$3");
  const variants = [stripped];
  if (stripped.includes("`")) variants.push(stripped.replace(/`\r?\n/g, " ").replace(/`(.)/g, "$1"));
  for (const variant of variants) {
    const ctx = { stdinShell: false };
    const commands = simpleCommands(variant, depth);
    if (commands.some((words) => mergesIn(words, depth, ctx, mayStartRun))) return true;
    if (ctx.stdinShell && depth < 4) {
      const argTexts = commands.map((w) => w.slice(1).filter((a) => !/^\d*[<>]/.test(a)).join(" "));
      if ([...bodies, ...argTexts].some(inner)) return true;
    } else if (ctx.stdinShell) return true;
  }
  return false;
}
