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
import { execFileSync, spawn } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { caseHash, evalsNeeded, RECORD, REPEAT, tree } from "./skill-evals.mjs"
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
function runCase(testCase) {
  return new Promise((resolve) => {
    const cliArgs = [
      "-p",
      "--output-format",
      "stream-json",
      "--verbose",
      "--max-turns",
      "4",
      "--tools",
      "Skill,Read,Grep,Glob",
      ...(model ? ["--model", model] : []),
    ]
    const child = spawn("claude", cliArgs, {
      shell: process.platform === "win32",
    })
    let buffer = ""
    let firstSkill = null
    const otherTools = []
    let settled = false
    const finish = (note) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      child.kill()
      const invoked = firstSkill ?? "none"
      const accepted = testCase.expect.includes(invoked)
      resolve({
        id: testCase.id,
        expect: testCase.expect,
        invoked,
        accepted,
        otherTools,
        note,
      })
    }
    const timer = setTimeout(() => finish("timeout"), TIMEOUT_MS)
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
        if (event.type === "assistant") {
          for (const block of event.message?.content ?? []) {
            if (block.type !== "tool_use") continue
            if (block.name === "Skill") {
              firstSkill = String(block.input?.skill ?? "").replace(/^.*:/, "")
              return finish("skill")
            }
            otherTools.push(block.name)
          }
        }
        if (event.type === "result") return finish("result")
      }
    })
    child.on("close", () => finish("closed"))
    child.stdin.end(testCase.prompt)
  })
}
const results = []
let next = 0
async function worker() {
  while (next < selected.length) {
    const testCase = selected[next++]
    const result = await runCase(testCase)
    results.push(result)
    console.log(
      `${
        result.accepted ? "PASS" : "FAIL"
      } ${result.id}: expected ${result.expect.join("|")}, got ${result.invoked} (${result.note})`,
    )
  }
}
await Promise.all(Array.from({ length: concurrency }, worker))
const passed = results.filter((r) => r.accepted).length
console.log(`\n${passed} of ${results.length} cases chose an accepted skill`)
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(results, null, 2))
if (record) {
  let saved = { cases: {} }
  try {
    saved = JSON.parse(readFileSync(RECORD, "utf8"))
  } catch {}
  const byId = Object.groupBy(results, (r) => r.id)
  for (const c of chosen) {
    const runs = byId[c.id] ?? []
    saved.cases[c.id] = { hash: caseHash(c), runs: runs.length, passes: runs.filter((r) => r.accepted).length, got: [...new Set(runs.map((r) => r.invoked))] }
  }
  if (need?.all || (!only.length && !need)) {
    saved.descriptions = evalsNeeded(tree(process.cwd(), null), tree(process.cwd(), null)).descriptions
    saved.cases = Object.fromEntries(cases.filter((c) => saved.cases[c.id]).map((c) => [c.id, saved.cases[c.id]]))
  }
  writeFileSync(RECORD, `${JSON.stringify({ descriptions: saved.descriptions, cases: saved.cases }, null, 2)}\n`)
  console.log(`recorded ${chosen.length} case(s) in ${RECORD}`)
}
process.exit(record || passed === results.length ? 0 : 1)
