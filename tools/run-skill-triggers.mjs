#!/usr/bin/env node

// Runs every case in tests/skill-triggers/cases.json through the real `claude`

// CLI and reports which project skill the model invoked first. The model gets

// a read-only tool set so a case that does not match a skill cannot edit the repo.

//

//   node tools/run-skill-triggers.mjs [--concurrency 3] [--ids ut-1,td-2] [--json out.json]

//

// A case passes when the first Skill call is one of `expect`, or when `expect`

// contains "none" and no Skill call happens. Cost: one short model run per case.

import { spawn } from "node:child_process"

import { readFileSync, writeFileSync } from "node:fs"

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

const selected = only.length ? cases.filter((c) => only.includes(c.id)) : cases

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

process.exit(passed === results.length ? 0 : 1)
