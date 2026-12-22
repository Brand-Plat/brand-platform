#!/usr/bin/env node
// Runs every case in tests/skill-triggers/cases.json through the real `claude`
// CLI and reports which project skill the model invoked first. The model gets
// a read-only tool set so a case that does not match a skill cannot edit the repo.
//
//   node tools/run-skill-triggers.mjs [--concurrency 3] [--ids ut-1,td-2] [--json out.json]
//   node tools/run-skill-triggers.mjs --record --for-change origin/main [--repeat 3]
//
// --for-change runs only what the change needs (every case if a description changed, factory/DECISIONS.md FD-008);
// --record writes each case's runs to tests/skill-triggers/results.json, which tools/skill-evals.mjs checks.
//
// A case passes when the first Skill call is one of `expect`, or when `expect`
// contains "none" and no Skill call happens. Cost: one short model run per case.
// A run that errors, hits a usage limit, times out or crashes is not a verdict: it is retried, then left out of the
// record, and the runner exits 2 (factory/DECISIONS.md FD-008).
import { execFileSync, spawn } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { caseHash, evalsNeeded, judge, RECORD, REPEAT, tally, tree } from "./skill-evals.mjs"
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
if (change) {
  const base = execFileSync("git", ["merge-base", change, "HEAD"], { encoding: "utf8" }).trim()
  need = evalsNeeded(tree(process.cwd(), base), tree(process.cwd(), null))
}
const chosen = need ? cases.filter((c) => need.cases.some((n) => n.id === c.id)) : only.length ? cases.filter((c) => only.includes(c.id)) : cases
const selected = chosen.flatMap((c) => Array.from({ length: repeat }, () => c))
function runOnce(testCase) {
  return new Promise((resolve) => {
    const cliArgs = ["-p", "--output-format", "stream-json", "--verbose", "--max-turns", "4", "--tools", "Skill,Read,Grep,Glob", ...(model ? ["--model", model] : [])]
    const child = spawn("claude", cliArgs, { shell: process.platform === "win32" })
    let buffer = ""
    let settled = false
    const finish = (verdict) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      child.kill()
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
        const verdict = judge(event)
        if (verdict) return finish(verdict)
      }
    })
    child.on("error", () => finish({ invoked: null, note: "error" }))
    child.on("close", () => finish({ invoked: null, note: "closed" }))
    child.stdin.end(testCase.prompt)
  })
}
const ran = (r) => r.note === "skill" || r.note === "result"
async function runCase(testCase) {
  let result
  for (let attempt = 1; attempt <= RETRIES; attempt += 1) {
    result = await runOnce(testCase)
    if (ran(result)) return result
    console.log(`RETRY ${testCase.id}: the run did not run (${result.note}), attempt ${attempt} of ${RETRIES}`)
    await new Promise((done) => setTimeout(done, 15_000 * attempt))
  }
  return result
}
const results = []
let next = 0
async function worker() {
  while (next < selected.length) {
    const testCase = selected[next++]
    const result = await runCase(testCase)
    results.push(result)
    const verdict = ran(result) ? (result.accepted ? "PASS" : "FAIL") : "NOT RUN"
    console.log(`${verdict} ${result.id}: expected ${result.expect.join("|")}, got ${result.invoked ?? "nothing"} (${result.note})`)
  }
}
await Promise.all(Array.from({ length: concurrency }, worker))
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
    saved.cases[c.id] = { hash: caseHash(c), runs, passes, got }
  }
  if (!short.length && (need?.all || (!only.length && !need))) {
    saved.descriptions = evalsNeeded(tree(process.cwd(), null), tree(process.cwd(), null)).descriptions
    saved.cases = Object.fromEntries(cases.filter((c) => saved.cases[c.id]).map((c) => [c.id, saved.cases[c.id]]))
  }
  writeFileSync(RECORD, `${JSON.stringify({ descriptions: saved.descriptions, cases: saved.cases }, null, 2)}\n`)
  console.log(`recorded ${chosen.length - short.length} case(s) in ${RECORD}`)
}
if (short.length) {
  console.error(`${short.length} case(s) could not get ${repeat} runs that ran (${short.map((c) => c.id).join(", ")}); the record keeps their old entries. Run again once the CLI answers.`)
  process.exit(2)
}
process.exit(record || passed === real.length ? 0 : 1)
