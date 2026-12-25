#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isLaunched } from "./agent-mark.mjs";
import { decideCommand, decidePath, patchTargets, pullRequestWrites, strictest } from "./policy.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Turns a harness event into what is about to happen: { command } or { paths }. Throws if it cannot. */
export function action(harness, event) {
  if (harness === "claude") {
    const input = event.tool_input ?? {};
    if (event.tool_name === "Bash" || event.tool_name === "PowerShell") return { command: required(input.command, "command") };
    return { paths: [required(input.file_path ?? input.notebook_path, "file_path")] };
  }
  if (harness === "codex") {
    const command = required(event.tool_input?.command, "tool_input.command");
    if (event.tool_name !== "apply_patch") return { command };
    const paths = patchTargets(command);
    return paths.length ? { paths } : { unreadPatch: true };
  }
  if (harness === "antigravity") {
    const call = event.toolCall ?? {};
    if (call.name === "run_command") return { command: required(call.args?.CommandLine, "toolCall.args.CommandLine") };
    return { paths: [required(call.args?.Path, "toolCall.args.Path")] };
  }
  throw new Error(`unknown harness "${harness}"`);
}

function required(value, name) {
  if (typeof value !== "string" || value === "") throw new Error(`the event has no ${name}`);
  return value;
}

/**
 * The decision for an event. Only a Claude Code session that no script launched may start a factory run, itself: not
 * through a subagent (`agent_id`), and not through a command a skill runs as it loads (FD-001 item 9).
 */
export function decide(harness, event, { mayStartRun = harness === "claude" && !isLaunched(process.env) && !event.agent_id } = {}) {
  const what = action(harness, event);
  const cwd = event.cwd || ROOT;
  if (what.command !== undefined) {
    const decision = decideCommand(what.command, { mayStartRun, cwd });
    if (decision?.decision === "deny") return decision;
    const powershell = harness === "claude" && event.tool_name === "PowerShell";
    const problem = pullRequestWrites(what.command, { powershell }).map((pr) => pullRequestProblem(pr, { cwd })).find(Boolean);
    return problem ? { decision: "deny", reason: problem } : decision;
  }
  if (what.unreadPatch) return { decision: "ask", reason: "The guard could not read which files this patch changes." };
  const plain = (p) => !/^([/\\]|[A-Za-z]:)/.test(p)
  return strictest(what.paths.map((p) => decidePath(plain(p) ? path.resolve(cwd, p) : p)));
}

/** The harness's output for a decision before a tool runs: { stdout, exitCode }. */
export function preOutput(harness, decision) {
  if (harness === "antigravity") {
    const verdict = !decision ? "allow" : decision.decision === "ask" ? "force_ask" : "deny";
    return { stdout: JSON.stringify(decision ? { decision: verdict, reason: decision.reason } : { decision: verdict }), exitCode: 0 };
  }
  if (!decision) return { stdout: "", exitCode: 0 };
  let { decision: verdict, reason } = decision;
  if (harness === "codex" && verdict === "ask") {
    verdict = "deny";
    reason = `Needs a human: ${reason} Stop and ask the founder to make or approve this change.`;
  }
  const hookSpecificOutput = { hookEventName: "PreToolUse", permissionDecision: verdict, permissionDecisionReason: reason };
  return { stdout: JSON.stringify({ hookSpecificOutput }), exitCode: 0 };
}

const runSync = (command, args, options) => spawnSync(command, args, { encoding: "utf8", timeout: 20_000, ...options });

/** The Python the repository's hooks use: the worktree's .venv, else python3, as .githooks/pre-push picks it (FD-012). */
function pythonIn(root) {
  for (const candidate of [".venv/Scripts/python.exe", ".venv/bin/python"]) if (existsSync(path.join(root, candidate))) return path.join(root, candidate);
  return "python3";
}

/** A path as this machine's programs read it: Git Bash's /c/... and /tmp/... become Windows paths on Windows. */
export function nativePath(p, platform = process.platform) {
  if (platform !== "win32") return p;
  const drive = /^\/([a-zA-Z])(\/.*)?$/.exec(p);
  if (drive) return `${drive[1].toUpperCase()}:${drive[2] ?? "/"}`;
  return /^\/tmp(\/|$)/.test(p) ? path.join(os.tmpdir(), p.slice(4)) : p;
}

/** owner/name of a GitHub remote URL, lowercased, or null. (FD-012) */
const repoOf = (url) => /github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/i.exec(url.trim())?.[1].toLowerCase() ?? null;

/**
 * Why CI's pull-request job would fail the title and body a `gh pr create` or `gh pr edit` sends, or null: the same
 * checks with the same inputs, run before the text leaves this machine, because a body sent by hand reached CI
 * unchecked and turned a pull request red (factory/DECISIONS.md FD-012). It works in the folder the command runs in,
 * after any `cd`. `exec` runs a program (tests replace it).
 */
export function pullRequestProblem(pr, { cwd, exec = runSync, platform = process.platform }) {
  const refuse = (why) => `${why} The agent guard runs CI's pull-request checks on a title and body before gh sends them (factory/DECISIONS.md FD-012).`;
  if (pr.fill) return refuse("gh --fill writes the title and body itself, so nothing checks them; pass --title and --body-file.");
  if (pr.bodyFile === "-") return refuse("A body read from stdin cannot be checked first; write it to a file and pass --body-file.");
  if (pr.action === "create" && (pr.title === null || (pr.body === null && pr.bodyFile === null))) return refuse("gh pr create needs --title and --body-file, so they can be checked.");
  if ([pr.title, pr.body].some((t) => t !== null && /\$[\w({]|`/.test(t))) return refuse("The title or body holds a shell expansion ($VAR, $(...) or a backtick), so the guard cannot see the text gh would send; write the body to a file and pass --body-file.");
  if (pr.bodyFile !== null && /[$`%]/.test(pr.bodyFile)) return refuse(`The body file ${pr.bodyFile} is named through a variable, so the guard cannot read it; give its path.`);
  if (pr.writesBodyFile) return refuse(`This command also writes the body file ${pr.bodyFile}, so the guard would check its old text; write the file in one command and send it in the next.`);
  const workdir = pr.dir ? path.resolve(cwd, nativePath(pr.dir, platform)) : cwd;
  const top = exec("git", ["rev-parse", "--show-toplevel"], { cwd: workdir });
  if (top.status !== 0) return refuse(`The command runs in ${workdir}, which is not a git checkout, so the guard cannot run the checks there.`);
  const root = top.stdout.trim();
  // another repository's pull request is judged by its own CI, not by this repository's checks (FD-012)
  const origin = repoOf(exec("git", ["remote", "get-url", "origin"], { cwd: root }).stdout ?? "");
  if (pr.repo && origin && !pr.repo.toLowerCase().replace(/^(https:\/\/)?github\.com\//, "").startsWith(origin)) return null;
  let current = {};
  if (pr.action === "edit") {
    const view = exec("gh", ["pr", "view", ...(pr.number ? [pr.number] : []), ...(pr.repo ? ["--repo", pr.repo] : []), "--json", "title,body,headRefName,baseRefName"], { cwd: root });
    if (view.status !== 0) return refuse(`Could not read the pull request to check the edit (${(view.stderr || "").trim()}).`);
    current = JSON.parse(view.stdout);
  }
  let body = pr.body ?? current.body ?? "";
  if (pr.bodyFile !== null) {
    const file = path.resolve(workdir, nativePath(pr.bodyFile, platform));
    if (!existsSync(file)) return refuse(`The body file ${pr.bodyFile} is not at ${file}; give its absolute path.`);
    body = readFileSync(file, "utf8");
  }
  const title = pr.title ?? current.title ?? "";
  const head = pr.head ?? current.headRefName ?? exec("git", ["branch", "--show-current"], { cwd: root }).stdout.trim();
  const base = pr.base ?? current.baseRefName ?? "main";
  const tip = exec("git", ["rev-parse", "--verify", "-q", `origin/${head}`], { cwd: root }).status === 0 ? `origin/${head}` : "HEAD";
  const diff = exec("git", ["diff", "--name-only", `origin/${base}...${tip}`], { cwd: root });
  if (diff.status !== 0) return refuse(`Could not list the files the pull request changes (${(diff.stderr || "").trim()}).`);
  const paths = diff.stdout.split("\n").filter(Boolean);
  const dir = mkdtempSync(path.join(os.tmpdir(), "pr-text-"));
  try {
    writeFileSync(path.join(dir, "body.md"), body);
    writeFileSync(path.join(dir, "paths.txt"), paths.join("\n"));
    const python = pythonIn(root);
    const checks = [
      exec(python, ["-I", "tools/check_commit.py", "--pr-title", title, "--pr-body", path.join(dir, "body.md"), "--branch", head, "--paths", path.join(dir, "paths.txt")], { cwd: root }),
      exec(python, ["-I", "tools/check_pr_scope.py", "--paths-file", path.join(dir, "paths.txt"), "--pr-body", path.join(dir, "body.md")], { cwd: root }),
    ];
    const failed = checks.filter((c) => c.status !== 0).map((c) => `${c.stdout ?? ""}${c.stderr ?? ""}`.trim() || "a check could not run");
    return failed.length ? refuse(`CI's pull-request job would fail this pull request:\n${failed.join("\n")}\nFix the title or body, then run the command again.`) : null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** True once the test-quality gate's own dependency (the TypeScript compiler) is installed. */
export function testQualityGateCanRun(root = ROOT) {
  return existsSync(path.join(root, "node_modules", "typescript", "package.json"));
}

/**
 * Claude Code's output for a command a skill runs as it loads. The hook can block such a command but not ask
 * about it (Claude Code blocks on "ask" too), so a command that needs a human is refused with that reason.
 */
export function skillOutput(decision) {
  if (!decision) return { stdout: "", exitCode: 0 };
  const reason = decision.decision === "ask" ? `Needs a human: ${decision.reason} A skill may not run it as it loads; run it yourself if it is needed.` : decision.reason;
  const hookSpecificOutput = { hookEventName: "PreSkillShellCommand", permissionDecision: "deny", permissionDecisionReason: reason };
  return { stdout: JSON.stringify({ hookSpecificOutput }), exitCode: 0 };
}

/** The harness's output when the agent may not finish yet: { stdout, stderr, exitCode }. */
export function stopOutput(harness, reason) {
  if (!reason) return { stdout: harness === "antigravity" ? "{}" : "", stderr: "", exitCode: 0 };
  if (harness === "antigravity") return { stdout: JSON.stringify({ decision: "continue", reason }), stderr: "", exitCode: 0 };
  if (harness === "codex") return { stdout: "", stderr: reason, exitCode: 2 };
  return { stdout: JSON.stringify({ decision: "block", reason }), stderr: "", exitCode: 0 };
}

/** The checks that take seconds and fail CI, run before the agent says it is done (Stop). */
export const STOP_CHECKS = [
  { name: "hygiene check (node tools/check-hygiene.mjs)", args: ["tools/check-hygiene.mjs"] },
  { name: "test-quality gate (G-058)", args: ["tools/check-test-quality.mjs"], needsInstall: true },
];

function stopReason(event) {
  if (event.stop_hook_active) return null;
  const failed = [];
  for (const check of STOP_CHECKS) {
    // G-058 needs the TypeScript compiler from `pnpm install`; without it, blocking would push the agent towards
    // installing dependencies without approval.
    if (check.needsInstall && !testQualityGateCanRun()) continue;
    const result = spawnSync(process.execPath, check.args, { cwd: ROOT, encoding: "utf8", timeout: 60_000 });
    if (result.status !== 0) failed.push(`The ${check.name} fails:\n${result.stdout}${result.stderr}`);
  }
  return failed.length ? `Fix these before finishing; CI runs the same checks.\n${failed.join("\n")}`.slice(0, 4000) : null;
}

/**
 * A settings file changed while the session runs: the change is not applied to this session (exit 2), so an agent
 * cannot loosen its own permissions or hooks mid-run. A human restarts the session to pick it up.
 */
export function configOutput(event) {
  const where = event.file_path ? ` (${event.file_path})` : "";
  return { stdout: "", stderr: `Settings changed during the session${where}; the change applies only after a restart.`, exitCode: 2 };
}

export function run(harness, kind, stdin) {
  if (kind === "config") {
    let event = {};
    try {
      event = JSON.parse(stdin || "{}");
    } catch {
    }
    return configOutput(event);
  }
  if (kind === "stop") {
    let event = {};
    try {
      event = JSON.parse(stdin || "{}");
    } catch {
    }
    return stopOutput(harness, stopReason(event));
  }
  try {
    if (kind === "skill") {
      if (harness !== "claude") throw new Error(`only Claude Code runs commands from skills, not ${harness}`);
      const event = JSON.parse(stdin);
      if (event.tool_name !== "Bash" && event.tool_name !== "PowerShell") throw new Error(`a skill command runs in Bash or PowerShell, not "${event.tool_name}"`);
      return skillOutput(decide(harness, event, { mayStartRun: false }));
    }
    if (kind !== "pre") throw new Error(`unknown hook event "${kind}"`);
    return preOutput(harness, decide(harness, JSON.parse(stdin)));
  } catch (error) {
    const reason = `The agent guard could not check this action (${error.message}), so it is refused. Tell a human: the hook configuration may be out of date.`;
    if (kind === "skill") return skillOutput({ decision: "deny", reason });
    return preOutput(harness === "codex" || harness === "antigravity" ? harness : "claude", { decision: "deny", reason });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let stdin = "";
  try {
    stdin = readFileSync(0, "utf8");
  } catch {
  }
  const out = run(process.argv[2], process.argv[3], stdin);
  if (out.stdout) process.stdout.write(out.stdout);
  if (out.stderr) process.stderr.write(out.stderr);
  process.exitCode = out.exitCode;
}
