#!/usr/bin/env node
// Runs every case in tests/skill-triggers/cases.json through the real `claude`
// CLI and reports which project skill the model invoked first. The model gets
// a read-only tool set so a case that does not match a skill cannot edit the repo.
//
//   node tools/run-skill-triggers.mjs [--concurrency 3] [--ids ut-1,td-2] [--json out.json]
//   node tools/run-skill-triggers.mjs --record --for-change origin/main [--repeat 3] [--ids ...] [--minutes N]
//
// --for-change runs only what the change needs (every case if a description changed, factory/DECISIONS.md FD-008);
// --record writes each case's runs to tests/skill-triggers/results.json, which tools/skill-evals.mjs checks, with the
// model and CLI that made them. With --for-change, a case that fails is run again on the branch and on the base, side
// by side in a worktree beside this one, so the record shows whether the change or the model moved it (FD-011).
// With --record, every run that ran is saved to .factory/skill-triggers-progress-<key>.json as it finishes, and the
// same command picks up from there, so a stopped eval loses only the runs in flight. The record is written only when
// the session has every run it needs; until then the runner exits 2, or 3 when --minutes N ran out (FD-011).
//
// A case passes when the first Skill call is one of `expect`, or when `expect`
// contains "none" and no Skill call happens. Cost: one short model run per case.
// A run that errors, hits a usage limit, times out or crashes is not a verdict: it is retried, then left out
// (factory/DECISIONS.md FD-008).
import { execFileSync, spawn, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { launchedEnv } from "./agent-guard/agent-mark.mjs"
import { caseHash, countRuns, evalProgress, evalsNeeded, judge, nextRecord, PAIRED, RECORD, REPEAT, runner, tree } from "./skill-evals.mjs"
const args = process.argv.slice(2)
const option = (name, fallback) => {
  const index = args.indexOf(name)
  return index === -1 ? fallback : args[index + 1]
}
const quit = (message, code = 2) => {
  console.error(message)
  process.exit(code)
}
const concurrency = Number(option("--concurrency", "3"))
const only = option("--ids", "")
  .split(",")
  .filter(Boolean)
const jsonOut = option("--json", "")
const model = option("--model", "")
const minutes = Number(option("--minutes", "0"))
const TIMEOUT_MS = 180_000
const RETRIES = 3
const { cases } = JSON.parse(readFileSync("tests/skill-triggers/cases.json", "utf8"))
const record = args.includes("--record")
const change = option("--for-change", "")
const repeat = Number(option("--repeat", record ? String(REPEAT) : "1"))
if (minutes > 0 && !record) quit("--minutes needs --record: only a recorded eval saves its runs to continue from (FD-011)")
const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim()
// Claude sees the folder it runs in. A folder named for the test primes it to reach for a skill: on the same commit, a
// folder named skill-triggers-base-* passed ci-2 and blp-2 in 12 of 12 runs, a neutral one in 2 of 12. So a record is
// made only from a folder no part of whose name is skill, trigger or eval, and the base runs beside it under a name
// like the branch's own (FD-011).
const TELLING = /(^|[-_. ])(skills?|triggers?|evals?)([-_. ]|$)/i
if (record && TELLING.test(path.basename(root)))
  quit(`refusing to record from ${path.basename(root)}: a folder named for the test biases which skill Claude picks; run from a worktree with a neutral name (FD-011)`)
let need = null
let base = null
if (change) {
  base = execFileSync("git", ["merge-base", change, "HEAD"], { encoding: "utf8" }).trim()
  need = evalsNeeded(tree(process.cwd(), base), tree(process.cwd(), null))
}
const needed = need ? cases.filter((c) => need.cases.some((n) => n.id === c.id)) : cases
const chosen = only.length ? needed.filter((c) => only.includes(c.id)) : needed
if (only.length && only.some((id) => !needed.some((c) => c.id === id)))
  quit(`--ids names case(s) this run does not cover: ${only.filter((id) => !needed.some((c) => c.id === id)).join(", ")}`)
if (!chosen.length) quit("no trigger case to run")
const deadline = minutes > 0 ? Date.now() + minutes * 60_000 : Infinity
const descriptions = evalsNeeded(tree(process.cwd(), null), tree(process.cwd(), null)).descriptions
// One progress file per set of cases, so a narrow rerun never overwrites or deletes a larger stopped eval (FD-011).
const key = JSON.stringify({ descriptions, base, repeat, model, ids: chosen.map((c) => c.id).sort() })
const PROGRESS = `.factory/skill-triggers-progress-${createHash("sha256").update(key).digest("hex").slice(0, 12)}.json`
const hashes = new Map(cases.map((c) => [c.id, caseHash(c)]))
let saved = []
if (record && existsSync(PROGRESS)) {
  try {
    const p = JSON.parse(readFileSync(PROGRESS, "utf8"))
    if (p.key === key) saved = p.runs.filter((r) => hashes.get(r.id) === r.hash)
  } catch (error) {
    console.error(`${PROGRESS} could not be read (${error.message}); starting over`)
  }
  if (saved.length) console.log(`continuing: ${saved.length} run(s) already done (${PROGRESS})`)
}
const ran = (r) => r.note === "skill" || r.note === "result"
function keep(result, phase) {
  if (!record || !ran(result)) return
  saved.push({ ...result, phase, hash: hashes.get(result.id) })
  mkdirSync(path.dirname(PROGRESS), { recursive: true })
  // written whole to a side file, then renamed, so a stop during the write never leaves half a file (FD-011)
  writeFileSync(`${PROGRESS}.tmp`, JSON.stringify({ key, runs: saved }))
  renameSync(`${PROGRESS}.tmp`, PROGRESS)
}
// on Windows the CLI runs under cmd (shell: true), so killing the child alone leaves claude holding its folder (FD-011)
const stop = (child) => (process.platform === "win32" && child.pid ? spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" }) : child.kill())
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
/** Removes the base worktree, retrying while a finished run still holds it; never throws, so the record is still written (FD-011). */
function removeWorktree(dir) {
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const out = spawnSync("git", ["worktree", "remove", "--force", dir], { encoding: "utf8" })
    if (out.status === 0) return rmSync(dir, { recursive: true, force: true })
    if (attempt === 5) console.error(`could not remove the base worktree ${dir}: ${out.stderr.trim()}; delete it, then run git worktree prune`)
    pause(2000 * attempt)
  }
}
const children = new Set()
let baseDir = null
// A Ctrl-C or kill stops the runs and removes the base worktree; the runs saved so far stay for the next start (FD-011).
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    for (const child of children) stop(child)
    if (baseDir) removeWorktree(baseDir)
    quit(`stopped by ${signal}; ${saved.length} run(s) saved in ${PROGRESS}`, 130)
  })
function runOnce(testCase, cwd = process.cwd()) {
  return new Promise((resolve) => {
    const cliArgs = ["-p", "--output-format", "stream-json", "--verbose", "--max-turns", "4", "--tools", "Skill,Read,Grep,Glob", ...(model ? ["--model", model] : [])]
    const child = spawn("claude", cliArgs, { cwd, env: launchedEnv(process.env), shell: process.platform === "win32" })
    children.add(child)
    let buffer = ""
    let settled = false
    let used = null
    const finish = (verdict) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      stop(child)
      children.delete(child)
      resolve({ id: testCase.id, expect: testCase.expect, ...verdict, runner: used, accepted: testCase.expect.includes(verdict.invoked) })
    }
    const timer = setTimeout(() => finish({ invoked: null, note: "timeout" }), TIMEOUT_MS)
    child.stdout.on("data", (chunk) => {
      buffer += chunk.toString("utf8")
      let newline
      while ((newline = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, newline)
        buffer = buffer.slice(newline + 1)
        let event
        try {
          event = JSON.parse(line)
        } catch {
          continue
        }
        used = runner(event) ?? used
        const verdict = judge(event)
        if (verdict) return finish(verdict)
      }
    })
    child.on("error", () => finish({ invoked: null, note: "error" }))
    child.on("close", () => finish({ invoked: null, note: "closed" }))
    child.stdin.end(testCase.prompt)
  })
}
async function runCase(testCase, cwd) {
  let result
  for (let attempt = 1; attempt <= RETRIES; attempt += 1) {
    result = await runOnce(testCase, cwd)
    if (ran(result)) return result
    console.log(`RETRY ${testCase.id}: the run did not run (${result.note}), attempt ${attempt} of ${RETRIES}`)
    await new Promise((done) => setTimeout(done, 15_000 * attempt))
  }
  return result
}
const attempts = []
async function runAll(jobs, phase) {
  let next = 0
  async function worker() {
    while (next < jobs.length && Date.now() < deadline) {
      const { testCase, cwd } = jobs[next++]
      const result = { ...(await runCase(testCase, cwd)), onBase: Boolean(cwd), phase }
      attempts.push(result)
      keep(result, phase)
      const verdict = ran(result) ? (result.accepted ? "PASS" : "FAIL") : "NOT RUN"
      console.log(`${verdict}${cwd ? " (base)" : ""} ${result.id}: expected ${result.expect.join("|")}, got ${result.invoked ?? "nothing"} (${result.note})`)
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
}
const all = () => (record ? saved : attempts.filter(ran))
const missing = (c, phase, onBase, want, cwd) =>
  Array.from({ length: Math.max(0, want - countRuns(all(), c.id, phase, onBase)) }, () => ({ testCase: c, cwd }))
function stopIf(left) {
  if (!left.length) return
  if (Date.now() >= deadline) quit(`stopped after ${minutes} minute(s); ${saved.length} run(s) saved in ${PROGRESS}. Run the same command again to continue (FD-011).`, 3)
  quit(`${left.length} case(s) could not get the runs they need (${left.map((c) => c.id).join(", ")}); ${saved.length} run(s) saved in ${PROGRESS}. Run the same command again once the CLI answers (FD-011).`)
}
await runAll(chosen.flatMap((c) => missing(c, "main", false, repeat)), "main")
if (record) {
  // A case with no runs is not failing: during an outage the paired phase never starts (FD-011).
  stopIf(evalProgress(chosen, saved, repeat).short)
  if (base) {
    const { failing, unpaired } = evalProgress(chosen, saved, repeat)
    if (unpaired.length) {
      baseDir = mkdtempSync(path.join(path.dirname(root), `${path.basename(root)}-`))
      execFileSync("git", ["worktree", "add", "--detach", "-q", baseDir, base])
      try {
        console.log(`\n${failing.length} case(s) fail; running each ${PAIRED} times on the branch and on the base ${base.slice(0, 7)} (FD-011)`)
        await runAll(unpaired.flatMap((c) => [...missing(c, "paired", false, PAIRED), ...missing(c, "paired", true, PAIRED, baseDir)]), "paired")
      } finally {
        removeWorktree(baseDir)
        baseDir = null
      }
      stopIf(evalProgress(chosen, saved, repeat).unpaired)
    }
  }
}
const real = all().filter((r) => !r.onBase)
const passed = real.filter((r) => r.accepted).length
console.log(`\n${passed} of ${real.length} runs chose an accepted skill; ${attempts.length - attempts.filter(ran).length} did not run`)
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(attempts, null, 2))
if (!record) process.exit(passed === real.length ? 0 : 1)
let committed = {}
try {
  committed = JSON.parse(readFileSync(RECORD, "utf8"))
} catch {}
const next = nextRecord({ saved: committed, cases, chosen, need, runs: saved, descriptions, repeat })
if (next.problem) quit(`not recorded: ${next.problem}; the runs stay in ${PROGRESS} (FD-011)`)
writeFileSync(RECORD, `${JSON.stringify(next.record, null, 2)}\n`)
rmSync(PROGRESS, { force: true })
console.log(`recorded ${chosen.length} case(s) in ${RECORD}${next.stamped ? " against the current descriptions" : ""}`)
