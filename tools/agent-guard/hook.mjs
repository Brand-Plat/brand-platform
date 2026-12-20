#!/usr/bin/env node
// Entry point for every harness's hooks: node tools/agent-guard/hook.mjs <harness> <event>
//   harness: claude | codex | antigravity
//   event:   pre   (before a shell command or file edit)  |  stop  (before the agent finishes)
//            skill (claude only: before a command a skill runs as it loads, Claude Code's PreSkillShellCommand)
//            config (claude only: a settings file changed during the session, Claude Code's ConfigChange)
// Configured in .claude/settings.json, .codex/hooks.json and .agents/hooks.json.
//
// Fails closed. Codex and Antigravity let an action through when a hook crashes, exits non-zero or
// prints bad JSON, and Claude Code does the same for any exit code but 2. So every error before a tool
// runs becomes an explicit, well-formed denial, printed with exit code 0.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decideCommand, decidePath, patchTargets, strictest } from "./policy.mjs";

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
    // Codex sends file edits as one apply_patch envelope; every file it names is checked.
    if (event.tool_name !== "apply_patch") return { command };
    const paths = patchTargets(command);
    // a patch whose files cannot be read is not waved through: the human sees it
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

export function decide(harness, event) {
  const what = action(harness, event);
  const cwd = event.cwd || ROOT;
  if (what.command !== undefined) return decideCommand(what.command);
  if (what.unreadPatch) return { decision: "ask", reason: "The guard could not read which files this patch changes." };
  // A plain relative path is joined to the event's folder; any other form (drive, UNC, device, rooted) goes to
  // decidePath whole, which folds it and decides whether it is inside the repository.
  const plain = (p) => !/^([/\\]|[A-Za-z]:)/.test(p)
  return strictest(what.paths.map((p) => decidePath(plain(p) ? path.resolve(cwd, p) : p)));
}

/** The harness's output for a decision before a tool runs: { stdout, exitCode }. */
export function preOutput(harness, decision) {
  if (harness === "antigravity") {
    // force_ask ignores cached "always allow" grants, so a protected file is asked about every time.
    const verdict = !decision ? "allow" : decision.decision === "ask" ? "force_ask" : "deny";
    return { stdout: JSON.stringify(decision ? { decision: verdict, reason: decision.reason } : { decision: verdict }), exitCode: 0 };
  }
  if (!decision) return { stdout: "", exitCode: 0 };
  let { decision: verdict, reason } = decision;
  if (harness === "codex" && verdict === "ask") {
    // Codex hooks cannot ask; a change that needs a human is refused with that instruction.
    verdict = "deny";
    reason = `Needs a human: ${reason} Stop and ask the founder to make or approve this change.`;
  }
  const hookSpecificOutput = { hookEventName: "PreToolUse", permissionDecision: verdict, permissionDecisionReason: reason };
  return { stdout: JSON.stringify({ hookSpecificOutput }), exitCode: 0 };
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
  // Only a denial or nothing: this hook can block a command but cannot approve or change one (Claude Code treats
  // "allow" here as no decision and blocks on "ask", "defer" and updatedInput), so never add an "allow" branch.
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
      // the change is refused whether or not its event can be read
    }
    return configOutput(event);
  }
  if (kind === "stop") {
    let event = {};
    try {
      event = JSON.parse(stdin || "{}");
    } catch {
      // A stop event that cannot be read does not trap the agent in a loop; the pre-commit hook and CI
      // still run the same gate.
    }
    return stopOutput(harness, stopReason(event));
  }
  try {
    if (kind === "skill") {
      if (harness !== "claude") throw new Error(`only Claude Code runs commands from skills, not ${harness}`);
      const event = JSON.parse(stdin);
      if (event.tool_name !== "Bash" && event.tool_name !== "PowerShell") throw new Error(`a skill command runs in Bash or PowerShell, not "${event.tool_name}"`);
      return skillOutput(decide(harness, event));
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
    // no input: run() refuses a pre-tool event it cannot read
  }
  const out = run(process.argv[2], process.argv[3], stdin);
  if (out.stdout) process.stdout.write(out.stdout);
  if (out.stderr) process.stderr.write(out.stderr);
  process.exitCode = out.exitCode;
}
