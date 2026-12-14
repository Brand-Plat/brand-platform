// Does a shell command merge a pull request? The founder merges; an agent never does
// (docs/process/ENGINEERING_WORKFLOW.md section 4). The command is split the way a shell would:
// quotes are respected, so text inside a commit message or a PR title is an argument, not a command.
// Command substitution ($(...) and backticks, also inside double quotes), subshells, wrappers such
// as sudo or env, and `bash -c` / `pwsh -Command` payloads are unwrapped and checked too.
// When in doubt it says yes: a false refusal costs a question, a missed merge costs the rule.

const SEPARATORS = new Set([";", "&", "|", "(", ")", "\n"]);
const WRAPPERS = new Set(["sudo", "env", "command", "builtin", "exec", "time", "nohup", "nice", "xargs", "doas", "call", "start", "&", ".", "{", "}", "!", "if", "then", "else", "do", "while", "until"]);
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

function mergesIn(words, depth) {
  while (words.length && (/^\w+=/.test(words[0]) || WRAPPERS.has(programName(words[0])))) {
    words = words.slice(1);
    while (words.length && /^-/.test(words[0])) words = words.slice(1); // wrapper flags (sudo -u x is rare; erring to check)
  }
  if (!words.length) return false;
  const program = programName(words[0]);
  const args = words.slice(1);
  if (SHELLS.has(program)) {
    const k = args.findIndex((a) => /^(-c|-command|-cmd|\/c|\/k|-encodedcommand|-e|-ec)$/i.test(a));
    if (k !== -1 && args[k + 1] !== undefined) {
      if (/^-(encodedcommand|e|ec)$/i.test(args[k])) return true; // an encoded payload cannot be inspected
      return depth < 4 && mergesPullRequest(args.slice(k + 1).join(" "), depth + 1);
    }
    return false;
  }
  const text = args.join(" ");
  const mergePath = /\/pulls\/[^/\s]+\/merge(?:[?#\s]|$)/.test(text);
  if (program === "gh") {
    const p = args.indexOf("pr");
    if (p !== -1) {
      let k = p + 1;
      while (k < args.length && /^-/.test(args[k])) k += /^(-R|--repo)$/.test(args[k]) ? 2 : 1;
      if (args[k] === "merge") return true;
    }
    if (args.includes("api")) {
      const put = args.some((a, k) => (/^(-X|--method)$/i.test(a) && /^put$/i.test(args[k + 1] ?? "")) || /^(-XPUT|--method=PUT)$/i.test(a));
      if (mergePath && put) return true;
      if (/mergePullRequest|enablePullRequestAutoMerge/.test(text)) return true;
      if (args.includes("graphql") && args.some((a) => /^query=@/.test(a))) return true; // query read from a file
    }
    return false;
  }
  if (HTTP.has(program) && mergePath) {
    const curlPut = args.some((a, k) => (/^(-X|--request)$/.test(a) && /^put$/i.test(args[k + 1] ?? "")) || /^(-XPUT|--request=PUT)$/i.test(a));
    return curlPut || psMethodIsPut(args);
  }
  return false;
}

export function mergesPullRequest(command, depth = 0) {
  return simpleCommands(command, depth).some((words) => mergesIn(words, depth));
}
