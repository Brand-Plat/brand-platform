// Tests for tools/sync-agent-skills.mjs (G-060, T0-027): the mirror is complete, drift is reported for each
// kind of difference, and third-party symlinked skills are left alone.
import assert from "node:assert/strict"
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, it } from "node:test"
import {
  findDrift,
  listSkills,
  writeMirror,
} from "../../tools/sync-agent-skills.mjs"

let root

function put(relative, content) {
  const file = path.join(root, relative)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, content)
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "skills-sync-"))
  put(".claude/skills/alpha/SKILL.md", "---\nname: alpha\n---\nbody\n")
  put(".claude/skills/alpha/references/notes.md", "notes\n")
  put(".claude/skills/beta/SKILL.md", "---\nname: beta\n---\n")
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe("sync-agent-skills", () => {
  it("lists real skill directories in order", () => {
    assert.deepEqual(listSkills(root), ["alpha", "beta"])
  })

  it("reports every file as missing before the first sync", () => {
    assert.deepEqual(findDrift(root), [
      ".agents/skills/alpha/SKILL.md: missing from the mirror",
      ".agents/skills/alpha/references/notes.md: missing from the mirror",
      ".agents/skills/beta/SKILL.md: missing from the mirror",
    ])
  })

  it("copies nested files and then reports no drift", () => {
    assert.deepEqual(writeMirror(root), ["alpha", "beta"])
    assert.equal(
      readFileSync(
        path.join(root, ".agents/skills/alpha/references/notes.md"),
        "utf8",
      ),
      "notes\n",
    )
    assert.deepEqual(findDrift(root), [])
  })

  it("reports a changed mirror file", () => {
    writeMirror(root)
    put(".agents/skills/beta/SKILL.md", "---\nname: beta\n---\nedited\n")
    assert.deepEqual(findDrift(root), [
      ".agents/skills/beta/SKILL.md: differs from .claude/skills/beta/SKILL.md",
    ])
  })

  it("reports a file that exists only in the mirror", () => {
    writeMirror(root)
    put(".agents/skills/alpha/extra.md", "stale\n")
    assert.deepEqual(findDrift(root), [
      ".agents/skills/alpha/extra.md: not in .claude/skills/alpha",
    ])
  })

  it("removes stale mirrored files when it writes", () => {
    writeMirror(root)
    put(".agents/skills/alpha/extra.md", "stale\n")
    writeMirror(root)
    assert.deepEqual(findDrift(root), [])
  })

  it("ignores line-ending differences", () => {
    writeMirror(root)
    put(".agents/skills/beta/SKILL.md", "---\r\nname: beta\r\n---\r\n")
    assert.deepEqual(findDrift(root), [])
  })

  it("does not mirror symlinked third-party skills", (context) => {
    put("elsewhere/third/SKILL.md", "third\n")
    try {
      symlinkSync(
        path.join(root, "elsewhere/third"),
        path.join(root, ".claude/skills/third"),
        "dir",
      )
    } catch {
      context.skip("symlinks are not permitted on this machine")
      return
    }
    assert.deepEqual(listSkills(root), ["alpha", "beta"])
  })

  it("returns no skills when the source directory is missing", () => {
    rmSync(path.join(root, ".claude"), { recursive: true })
    assert.deepEqual(listSkills(root), [])
    assert.deepEqual(findDrift(root), [])
  })
})
