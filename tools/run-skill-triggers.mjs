#!/usr/bin/env node
// Runs every case in tests/skill-triggers/cases.json through the real `claude`
// CLI and reports which project skill the model invoked first. The model gets
// a read-only tool set so a case that does not match a skill cannot edit the repo.
//
//   node tools/run-skill-triggers.mjs [--concurrency 3] [--ids ut-1,td-2] [--json out.json]
//   node tools/run-skill-triggers.mjs --record --for-change origin/main [--repeat 3]
//
// --for-change runs only what the change needs (every case if a description changed, factory/DECISIONS.md FD-008);
// --record writes each case's runs to tests/skill-triggers/results.json, which tools/skill-evals.mjs checks, with the
// model and CLI that made them. With --for-change, a case that fails is run again on the branch and on the base, side
// by side in a temporary worktree, so the record shows whether the change or the model moved it (FD-011).
// With --record, every run that ran is saved to .factory/skill-triggers-progress.json as it finishes, and the same
// command picks up from there, so a stopped eval loses only the runs in flight. --minutes N stops taking new runs
// after N minutes and exits 3; run the same command again to continue (FD-011).
//
// A case passes when the first Skill call is one of `expect`, or when `expect`
// contains "none" and no Skill call happens. Cost: one short model run per case.
// A run that errors, hits a usage limit, times out or crashes is not a verdict: it is retried, then left out of the
// record, and the runner exits 2 (factory/DECISIONS.md FD-008).
import { execFileSync, spawn, spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { caseHash, evalsNeeded, judge, PAIRED, passes, RECORD, REPEAT, runner, tally, tree } from "./skill-evals.mjs"
const args = process.argv.slice(2)
const option = (name, fallback) => {
  const index = args.indexOf(name)
  return index === -1 ? fallback : args[index + 1]
}
const concurrency = Number(option("--concurrency", "3"))
const only = option("--ids", "")
  .split(",")
  .filter(Boolean)
const jsonOut = option("--json", "")
const model = option("--model", "")
const TIMEOUT_MS = 180_000
const RETRIES = 3
const { cases } = JSON.parse(
  readFileSync("tests/skill-triggers/cases.json", "utf8"),
)
const record = args.includes("--record")
const change = option("--for-change", "")
const repeat = Number(option("--repeat", record ? String(REPEAT) : "1"))
let need = null
let base = null
const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim()
// Claude sees the folder it runs in. A folder named for the test primes it to reach for a skill: on the same commit, a
// folder named skill-triggers-base-* passed ci-2 and blp-2 in 12 of 12 runs, a neutral one in 2 of 12. So a record is
// made only from a neutrally named folder, and the base runs beside it under a name like the branch's own (FD-011).
const TELLING = /skill|trigger|eval/i
if (record && TELLING.test(path.basename(root))) {
  console.error(`refusing to record from ${path.basename(root)}: a folder named for the test biases which skill Claude picks; run from a worktree with a neutral name (FD-011)`)
  process.exit(2)
}
if (change) {
  base = execFileSync("git", ["merge-base", change, "HEAD"], { encoding: "utf8" }).trim()
  need = evalsNeeded(tree(process.cwd(), base), tree(process.cwd(), null))
}
const needed = need ? cases.filter((c) => need.cases.some((n) => n.id === c.id)) : cases
const chosen = only.length ? needed.filter((c) => only.includes(c.id)) : needed
const minutes = Number(option("--minutes", "0"))
const deadline = minutes > 0 ? Date.now() + minutes * 60_000 : Infinity
const PROGRESS = ".factory/skill-triggers-progress.json"
const runners = new Set()
const progressKey = JSON.stringify({ descriptions: evalsNeeded(tree(process.cwd(), null), tree(process.cwd(), null)).descriptions, base, repeat, model })
const hashes = new Map(cases.map((c) => [c.id, caseHash(c)]))
let saved_runs = []
if (record && existsSync(PROGRESS)) {
  try {
    const p = JSON.parse(readFileSync(PROGRESS, "utf8"))
    if (p.key === progressKey) {
      saved_runs = p.runs.filter((r) => hashes.get(r.id) === r.hash)
      for (const used of p.runners ?? []) runners.add(used)
    }
  } catch {}
  if (saved_runs.length) console.log(`continuing: ${saved_runs.length} run(s) already done (${PROGRESS})`)
}
function keep(result, phase) {
  if (!record || !ran(result)) return
  saved_runs.push({ ...result, phase, hash: hashes.get(result.id) })
  mkdirSync(path.dirname(PROGRESS), { recursive: true })
  writeFileSync(PROGRESS, JSON.stringify({ key: progressKey, runners: [...runners], runs: saved_runs }))
}
const done = (id, phase, onBase) => saved_runs.filter((r) => r.id === id && r.phase === phase && r.onBase === onBase)
function outOfTime(left) {
  if (Date.now() < deadline || !left) return
  console.error(`stopped after ${minutes} minute(s); ${saved_runs.length} run(s) saved in ${PROGRESS}. Run the same command again to continue (FD-011).`)
  process.exit(3)
}
const ran = (r) => r.note === "skill" || r.note === "result"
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
function runOnce(testCase, cwd = process.cwd()) {
  return new Promise((resolve) => {
    const cliArgs = ["-p", "--output-format", "stream-json", "--verbose", "--max-turns", "4", "--tools", "Skill,Read,Grep,Glob", ...(model ? ["--model", model] : [])]
    const child = spawn("claude", cliArgs, { cwd, shell: process.platform === "win32" })
    let buffer = ""
    let settled = false
    const finish = (verdict) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      stop(child)
      resolve({ id: testCase.id, expect: testCase.expect, ...verdict, accepted: testCase.expect.includes(verdict.invoked) })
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
        const used = runner(event)
        if (used) runners.add(JSON.stringify(used))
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
async function runAll(jobs, label = "", phase = "main") {
  const out = []
  let next = 0
  async function worker() {
    while (next < jobs.length && Date.now() < deadline) {
      const { testCase, cwd } = jobs[next++]
      const result = { ...(await runCase(testCase, cwd)), onBase: Boolean(cwd) }
      out.push(result)
      keep(result, phase)
      const verdict = ran(result) ? (result.accepted ? "PASS" : "FAIL") : "NOT RUN"
      console.log(`${verdict}${label && cwd ? label : ""} ${result.id}: expected ${result.expect.join("|")}, got ${result.invoked ?? "nothing"} (${result.note})`)
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  return out
}
const fill = (c, phase, onBase, want, cwd) => Array.from({ length: Math.max(0, want - done(c.id, phase, onBase).length) }, () => ({ testCase: c, cwd }))
const results = []
results.push(...saved_runs.filter((r) => r.phase === "main" && chosen.some((c) => c.id === r.id)))
results.push(...(await runAll(chosen.flatMap((c) => fill(c, "main", false, repeat)))))
outOfTime(chosen.some((c) => fill(c, "main", false, repeat).length))
const baseRuns = saved_runs.filter((r) => r.phase === "paired" && r.onBase)
results.push(...saved_runs.filter((r) => r.phase === "paired" && !r.onBase))
if (record && base) {
  const failing = chosen.filter((c) => !passes(tally(results.filter((r) => r.id === c.id && r.phase !== "paired"), c.expect)))
  const left = failing.flatMap((c) => fill(c, "paired", false, PAIRED).length + fill(c, "paired", true, PAIRED).length ? [c] : [])
  if (left.length) {
    const dir = mkdtempSync(path.join(path.dirname(root), `${path.basename(root)}-`))
    execFileSync("git", ["worktree", "add", "--detach", "-q", dir, base])
    try {
      console.log(`\n${failing.length} case(s) fail; running each ${PAIRED} times on the branch and on the base ${base.slice(0, 7)} (FD-011)`)
      const jobs = left.flatMap((c) => [...fill(c, "paired", false, PAIRED), ...fill(c, "paired", true, PAIRED, dir)])
      for (const r of await runAll(jobs, " (base)", "paired")) (r.onBase ? baseRuns : results).push(r)
    } finally {
      removeWorktree(dir)
    }
    outOfTime(left.some((c) => fill(c, "paired", false, PAIRED).length + fill(c, "paired", true, PAIRED).length))
  }
}
const real = results.filter(ran)
const passed = real.filter((r) => r.accepted).length
console.log(`\n${passed} of ${real.length} runs chose an accepted skill; ${results.length - real.length} did not run`)
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(results, null, 2))
const byId = Object.groupBy(results, (r) => r.id)
const short = chosen.filter((c) => tally(byId[c.id] ?? [], c.expect).runs < repeat)
if (record) {
  let saved = { cases: {} }
  try {
    saved = JSON.parse(readFileSync(RECORD, "utf8"))
  } catch {}
  for (const c of chosen) {
    if (short.includes(c)) continue
    const { runs, passes, got } = tally(byId[c.id], c.expect)
    const onBase = baseRuns.filter((r) => r.id === c.id)
    const compared = onBase.length ? (({ runs, passes, got }) => ({ base: { runs, passes, got } }))(tally(onBase, c.expect)) : {}
    saved.cases[c.id] = { hash: caseHash(c), runs, passes, got, ...compared }
  }
  saved.runner = runners.size === 1 ? JSON.parse([...runners][0]) : { model: [...runners].map((r) => JSON.parse(r).model).join(" + ") || null, cli: [...runners].map((r) => JSON.parse(r).cli).join(" + ") || null }
  if (!short.length && (need?.all || (!only.length && !need))) {
    saved.descriptions = evalsNeeded(tree(process.cwd(), null), tree(process.cwd(), null)).descriptions
    saved.cases = Object.fromEntries(cases.filter((c) => saved.cases[c.id]).map((c) => [c.id, saved.cases[c.id]]))
  }
  writeFileSync(RECORD, `${JSON.stringify({ descriptions: saved.descriptions, runner: saved.runner, cases: saved.cases }, null, 2)}\n`)
  console.log(`recorded ${chosen.length - short.length} case(s) in ${RECORD}`)
  if (!short.length) rmSync(PROGRESS, { force: true })
}
if (short.length) {
  console.error(`${short.length} case(s) could not get ${repeat} runs that ran (${short.map((c) => c.id).join(", ")}); the record keeps their old entries. Run again once the CLI answers.`)
  process.exit(2)
}
process.exit(record || passed === real.length ? 0 : 1)
