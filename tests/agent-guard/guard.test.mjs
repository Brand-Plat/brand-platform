// Tests for tools/agent-guard (T0-027): every deny and ask rule has a case that triggers it and a
// near-miss that must stay allowed; each harness adapter is run through the real command line with that
// harness's event shape, including the failures that would otherwise let an action through.
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, it } from "node:test"
import * as policy from "../../tools/agent-guard/policy.mjs"
import { GENERATED, decideCommand, decidePath, patchTargets, stripHeredocs, stripQuoted, writeTargets } from "../../tools/agent-guard/policy.mjs"
import { STOP_CHECKS, configOutput, decide, nativePath, pullRequestProblem, stopOutput, testQualityGateCanRun } from "../../tools/agent-guard/hook.mjs"

const shell = (command) => decideCommand(command)?.decision ?? "allow"
const file = (p) => decidePath(p)?.decision ?? "allow"

describe("command guard", () => {
  const cases = [
    ["git commit --no-verify -m x", "deny"],
    ["git commit --no-veri -m x", "deny"],
    ["git commit -n -m x", "deny"],
    ["git commit -anm x", "deny"],
    ["git push --no-verify", "deny"],
    ["git commit --no-gpg-sign -m x", "deny"],
    ["git -c commit.gpgsign=false commit -m x", "deny"],
    ["git config core.hooksPath /dev/null", "deny"],
    ["git config core.hookspath /dev/null", "deny"],
    ["git config --unset core.hooksPath", "deny"],
    ["git config set core.hooksPath x", "deny"],
    ["git -c core.hooksPath=/dev/null commit -m x", "deny"],
    ["GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=x git commit -m y", "deny"],
    ["git config core.hooksPath", "allow"],
    ["git config --get core.hooksPath", "allow"],
    ["git config get core.hooksPath", "allow"],
    ["git config core.hooksPath || echo unset", "allow"],
    ["git push --force origin main", "deny"],
    ["git push -f origin main", "deny"],
    ["git push origin +main", "deny"],
    ["git push --force-with-lease origin x", "ask"],
    ["gh pr merge 3 --squash", "deny"],
    ["gh pr merge --auto --squash", "deny"],
    ["gh -R o/r pr merge 3", "deny"],
    ["gh api -X PUT repos/o/r/pulls/3/merge", "deny"],
    ["gh api -X PUT 'repos/o/r/pulls/3/merge' -f merge_method=squash", "deny"],
    ["gh api -X PUT repos/o/r/pulls/$PR/merge", "deny"],
    ["gh api --method PUT repos/o/r/pulls/${N}/merge", "deny"],
    ["gh api graphql -f query='mutation{mergePullRequest(input:{pullRequestId:\"x\"}){clientMutationId}}'", "deny"],
    ["gh api graphql -f query='mutation{enablePullRequestAutoMerge(input:{pullRequestId:\"x\"}){clientMutationId}}'", "deny"],
    ["curl -X PUT -H 'Authorization: token x' https://api.github.com/repos/o/r/pulls/3/merge", "deny"],
    ["Invoke-RestMethod -Method Put -Uri https://api.github.com/repos/o/r/pulls/3/merge", "deny"],
    ["gh pr 'merge' 3", "deny"],
    ["cd x && gh pr merge 3", "deny"],
    ["& gh.exe pr merge 3", "deny"],
    // approvals and the GitHub login (factory/DECISIONS.md): an approval on the founder's account is what lets a merge through
    ["gh pr review 3 --approve", "deny"],
    ["gh pr review 3 -a -b ok", "deny"],
    ["gh pr review --approve=true 3", "deny"],
    ["gh -R o/r pr review 3 --approve", "deny"],
    ["gh pr review 3 $FLAG", "deny"],
    ["gh api -X POST repos/o/r/pulls/3/reviews -f event=APPROVE", "deny"],
    ["gh api repos/o/r/pulls/3/reviews -f event=$EVENT", "deny"],
    ["gh api graphql -f query='mutation{addPullRequestReview(input:{pullRequestId:\"x\",event:APPROVE}){clientMutationId}}'", "deny"],
    ["curl -X POST -d '{\"event\":\"APPROVE\"}' https://api.github.com/repos/o/r/pulls/3/reviews", "deny"],
    ["gh auth token", "deny"],
    ["gh auth switch --user someone", "deny"],
    ["gh auth -h github.com switch", "deny"],
    ["gh auth login --with-token", "deny"],
    ["gh auth refresh -s admin:org", "deny"],
    ["bash -c 'gh auth token'", "deny"],
    ["gh auth status -t", "deny"],
    ["gh auth status --show-token", "deny"],
    ["gh auth git-credential get", "deny"],
    ["printf 'protocol=https\\nhost=github.com\\n' | git credential fill", "deny"],
    ["git -c core.askPass=x credential approve", "deny"],
    ["gh api -X POST repos/o/r/pulls/18/reviews --input body.json", "deny"],
    ["gh api repos/o/r/pulls/18/reviews -F event=@ev.txt", "deny"],
    ["gh api repos/o/r/pulls/18/reviews -f body=ok", "deny"],
    ["curl -X POST -d @body.json https://api.github.com/repos/o/r/pulls/3/reviews", "deny"],
    ["git -C /tmp credential fill", "deny"],
    ["git --git-dir .git credential fill", "deny"],
    ["git credential-manager get", "deny"],
    ["git-credential-manager get", "deny"],
    ["gh alias set tk 'auth token'", "deny"],
    ["gh config get oauth_token -h github.com", "deny"],
    ["gh api -X GET -X POST repos/o/r/pulls/18/reviews -f event=APPROVE", "deny"],
    ["gh api --method GET --method POST repos/o/r/pulls/18/reviews -f event=APPROVE", "deny"],
    ["curl -X GET -X POST -d '{\"event\":\"APPROVE\"}' https://api.github.com/repos/o/r/pulls/3/reviews", "deny"],
    ["gh api -X GET repos/o/r/pulls/18/reviews -f event=APPROVE", "deny"],
    ["gh api -X POST -X GET repos/o/r/pulls/18/reviews -f per_page=100", "allow"],
    // T0-095: the merge runs in GitHub when a workflow is dispatched, and founder_plan is answered only by the founder
    ["gh workflow run factory-merge.yml -f pr=3 -f sha=abc", "deny"],
    ["gh workflow run ci.yml", "deny"],
    ["gh --repo o/r workflow run 123", "deny"],
    ["gh api -X POST repos/o/r/actions/workflows/factory-merge.yml/dispatches -f ref=main", "deny"],
    ["curl -X POST https://api.github.com/repos/o/r/actions/workflows/1/dispatches -d '{}'", "deny"],
    ["pnpm factory approve T0-095", "deny"],
    ["pnpm factory revise T0-095 tighten AC-2", "deny"],
    ["node tools/factory/run.mjs approve T0-095", "deny"],
    ["gh workflow list", "allow"],
    ["gh workflow view factory-merge.yml", "allow"],
    ["gh api repos/o/r/actions/workflows/factory-merge.yml/dispatches", "allow"],
    ["pnpm factory run T0-095", "deny"],
    ["node tools/factory/run.mjs run T0-095", "deny"],
    ["gh run rerun 123 --failed", "deny"],
    ["gh run view 123 --log", "allow"],
    ["pnpm run lint", "allow"],
    ["pnpm run factory run T0-095", "deny"],
    ["pnpm exec node tools/factory/run.mjs approve T0-095", "deny"],
    ["pnpm run factory:validate", "allow"],
    ["pnpm factory:mutate", "allow"],
    ["cd tools/factory && node run.mjs run T0-095", "deny"],
    ["node --no-warnings tools/factory/run.mjs run T0-095", "deny"],
    // T0-134: stopping a run starts, approves and merges nothing
    ["pnpm factory stop T0-095", "allow"],
    ["node tools/factory/run.mjs doctor", "allow"],
    ["pnpm factory doctor", "allow"],
    ["pnpm factory doctor", "allow"],
    ["gh alias list", "allow"],
    ["gh config get git_protocol", "allow"],
    ["gh api -X GET repos/o/r/pulls/18/reviews -f per_page=100", "allow"],
    ["gh api repos/o/r/pulls/18/reviews -f event=COMMENT -f body='I approve of the naming'", "allow"],
    ["gh api repos/o/r/pulls/18/reviews -f event=COMMENT -f body=ok", "allow"],
    ["gh api repos/o/r/pulls/18/reviews -f event=REQUEST_CHANGES -f body=fix", "allow"],
    ["gh api -X GET repos/o/r/pulls/18/reviews", "allow"],
    ["git credential-manager --version", "allow"],
    ["gh pr review 3 --comment -b looks-fine", "allow"],
    ["gh pr review 3 --request-changes -b fix", "allow"],
    ["gh api repos/o/r/pulls/3/reviews", "allow"],
    ["gh auth status", "allow"],
    ["git -c credential.helper='!gh auth git-credential' fetch", "allow"],
    ["sleep 1 & gh pr merge 3", "deny"],
    ["( gh pr merge 3 )", "deny"],
    ["echo $(gh pr merge 3)", "deny"],
    ['echo "$(gh pr merge 3)"', "deny"],
    ["echo `gh pr merge 3`", "deny"],
    ["sudo gh pr merge 3", "deny"],
    ["env GH_TOKEN=x gh pr merge 3", "deny"],
    ['bash -c "gh pr merge 3"', "deny"],
    ['pwsh -c "gh api -X PUT repos/o/r/pulls/3/merge"', "deny"],
    ["pwsh -EncodedCommand ZwBoAA==", "deny"],
    ["gh pr -R o/r merge 3", "deny"],
    ["Invoke-WebRequest -Method Put -Uri https://api.github.com/repos/o/r/pulls/3/merge", "deny"],
    ["Invoke-RestMethod -Method:Put -Uri https://api.github.com/repos/o/r/pulls/3/merge", "deny"],
    ["irm -Meth Put https://api.github.com/repos/o/r/pulls/3/merge", "deny"],
    ["gh api graphql -F query=@m.graphql", "deny"],
    ["{ gh pr merge 3; }", "deny"],
    ["if true; then gh pr merge 3; fi", "deny"],
    ["git commit -F - <<EOF\n`gh pr merge 3`\nEOF", "deny"],
    ["cat <<EOF\n$(gh pr merge 3)\nEOF", "deny"],
    ["cat <<EOF | bash\ngh pr merge 3\nEOF", "deny"],
    ["git commit -F - <<'EOF'\nfix: `gh pr merge 3` is refused\nEOF", "allow"],
    ["git commit -F - <<EOF\nfix: gh pr merge 3 is refused\nEOF", "allow"],
    ["sudo -E gh pr merge 3", "deny"],
    ["sudo -S gh pr merge 3", "deny"],
    ["xargs -r gh pr merge", "deny"],
    ["xargs -t gh pr merge", "deny"],
    ["sudo -u me -E gh pr merge 3", "deny"],
    ["git branch --merged | xargs -r git branch -d", "allow"],
    ["gh pr create --title x --body \"$(cat <<'EOF'\n## Summary\n\n```\ngh pr merge 3\n```\nEOF\n)\"", "allow"],
    ["gh api -X=PUT repos/o/r/pulls/3/merge", "deny"],
    ["P=repos/o/r/pulls/3/merge; gh api -X PUT $P", "deny"],
    ["M=PUT; gh api -X $M repos/o/r/pulls/3/merge", "deny"],
    ["gh api graphql --input q.json", "deny"],
    ["gh api graphql -f query=\"$Q\"", "deny"],
    ["gh alias set mm 'pr merge'", "deny"],
    ["timeout 60 gh pr merge 3", "deny"],
    ["eval \"gh pr merge 3\"", "deny"],
    ["bash -lc \"gh pr merge 3\"", "deny"],
    ["sh -xc 'gh pr merge 3'", "deny"],
    ["echo gh pr merge 3 | bash", "deny"],
    ["bash <<< \"gh pr merge 3\"", "deny"],
    ["bash <<EOF\ngh pr merge 3\nEOF", "deny"],
    ["Invoke-Expression 'gh pr merge 3'", "deny"],
    ["Start-Process gh -ArgumentList 'pr','merge','3'", "deny"],
    ["nice -n 10 gh pr merge 3", "deny"],
    ["sudo -u me gh pr merge 3", "deny"],
    ["gh pr mer`ge 3", "deny"],
    ["function f { gh pr merge 3; }; f", "deny"],
    ["echo $(echo $(echo $(echo $(echo $(gh pr merge 3)))))", "deny"],
    ["wget --method=PUT https://api.github.com/repos/o/r/pulls/3/merge", "deny"],
    ["http PUT https://api.github.com/repos/o/r/pulls/3/merge", "deny"],
    ["gh api -X PUT repos/o/r/pulls/3/merge/", "deny"],
    ["bash -e tools/build.sh", "allow"],
    ["sh -e -c \"echo hi\"", "allow"],
    ["git commit -F - <<'EOF'\nfix: x\n\n(gh pr merge 3) is refused\nEOF", "allow"],
    ["gh pr diff 3 | grep merge", "allow"],
    ["echo \"gh pr merge 3\" > notes.txt", "allow"],
    ["gh api repos/o/r/pulls/3/merge -X GET", "allow"],
    ["npm run merge", "allow"],
    ["gh pr view merge", "allow"],
    ["git reset --hard HEAD~1", "ask"],
    ["git clean -fd", "ask"],
    ["git branch -D old", "ask"],
    ["rm -rf /", "deny"],
    ["rm -rf .git", "deny"],
    ["rm -rf *", "deny"],
    ["Remove-Item -Recurse -Force .git", "deny"],
    ["Remove-Item -Recurse -Force C:\\", "deny"],
    ["Remove-Item -Recurse -Force $HOME", "deny"],
    ["echo x > docs/product/TASKS.md", "deny"],
    ["echo x >> docs/process/current-status.md", "deny"],
    ["sed -i 's/a/b/' docs/testing/QUALITY_GATES.md", "deny"],
    ["Set-Content -Path \"docs/product/TRACEABILITY.md\" -Value x", "deny"],
    ["cp other.json tools/test-quality-baseline.json", "deny"],
    ["echo '[core]' >> .git/config", "deny"],
    ["tee .claude/settings.local.json < x.json", "deny"],
    ["echo x > AGENTS.md", "ask"],
    ["git diff --output=../run/plan.md origin/main...HEAD", "deny"],
    ["git show --output x.patch HEAD", "deny"],
    ["git log -p --output=log.txt", "deny"],
    ['git diff "--output=x.txt" HEAD~1', "deny"],
    ["git diff '--output' x.txt", "deny"],
    ["git diff --out\\put=x", "deny"],
    ["git log -1 --format='format:{}' \"--output=../.factory/runs/T0-1/founder-plan.json\"", "deny"],
    ["git -C ../wt -c core.pager=cat show '--output=x' HEAD", "deny"],
    ["cd a && env git diff \"--output\"=y", "deny"],
    ["git diff $(echo --output=x)", "deny"],
    ["git diff `echo --output=x`", "deny"],
    ["git diff ${X:---output=x}", "deny"],
    ["X=--output=x; git diff $X", "deny"],
    ["git diff HEAD > ../.factory/runs/T0-1/founder-plan.json", "deny"],
    ["git log -1 >> notes.md", "deny"],
    ["git show HEAD 2>&1 | head -50", "allow"],
    ["git diff --stat 2>/dev/null", "allow"],
    ["git log --format='%H => %s' -5", "allow"],
    ["(git diff $(echo --output=x))", "deny"],
    ["echo \"$(git diff $X)\"", "deny"],
    ["git diff `printf -- --output`=x", "deny"],
    ["files=$(git diff --name-only origin/main...HEAD)", "allow"],
    ["for f in a b; do git diff -- \"$f\"; done", "allow"],
    ["git log --oneline -5 && echo $HOME", "allow"],
    ["echo \"$(git log -1 --format=%H)\"", "allow"],
    ["git diff --output-indicator-new=+ HEAD", "allow"],
    ["git status && git log --oneline -- docs/--output.md", "allow"],
    ["git diff --stat origin/main...HEAD", "allow"],
    ["git log --oneline -5", "allow"],
    ["git commit -m 'docs: explain git diff --output'", "allow"],
    ["git commit -m 'fix: handle --no-verify in the docs'", "allow"],
    ['git commit -m "refactor: rename -n flag"', "allow"],
    ['git commit -m "docs: a -> b"', "allow"],
    ["git commit --no-edit", "allow"],
    ["git push -u origin remediation/wave-2", "allow"],
    ["gh pr view 3 --json mergeable,mergeStateStatus", "allow"],
    ['gh pr list --search "is:merged"', "allow"],
    ["gh pr checks 3", "allow"],
    ['git commit -m "docs: explain gh pr merge"', "allow"],
    ['git commit -m "fix: gh api -X PUT repos/o/r/pulls/3/merge"', "allow"],
    ["gh api repos/o/r/pulls/3/merge", "allow"],
    ["git merge main", "allow"],
    ["gh pr create --title 'merge the docs'", "allow"],
    ['gh pr create --title "pr merge notes" --body x', "allow"],
    ['gh issue create --body "run gh pr merge after review"', "allow"],
    ['git commit -m "docs: a; gh pr merge 3"', "allow"],
    ["gh api graphql -f query='query{viewer{login}}'", "allow"],
    ["irm https://api.github.com/repos/o/r/pulls/3/merge", "allow"],
    ["git reset --soft HEAD~1", "allow"],
    ["git branch -d merged", "allow"],
    ["git clean -n", "allow"],
    ["rm -rf .next", "allow"],
    ["Remove-Item -Recurse -Force node_modules", "allow"],
    ["grep x docs/product/TASKS.md > out.txt", "allow"],
    ["cat docs/product/TASKS.md", "allow"],
    ["sed -n 1,5p docs/product/TASKS.md", "allow"],
    ["python3 -I tools/tasks/render.py 2>&1 | tee render.log", "allow"],
    ["pnpm test", "allow"],
    ["cat > notes.md <<'EOF'\ngit commit --no-verify\ngit push --force\nEOF", "allow"],
    ["cat > notes.md <<EOF\ngit config core.hooksPath x\nEOF\ngit commit --no-verify", "deny"],
  ]
  for (const [command, expected] of cases) {
    it(`${expected}: ${command.split("\n")[0]}`, () => assert.equal(shell(command), expected))
  }

  it("explains why a command was refused", () => {
    assert.match(decideCommand("git commit --no-verify").reason, /repository hooks/)
    assert.match(decideCommand("echo x > docs/product/TASKS.md").reason, /writes docs\/product\/TASKS\.md.*build_views\.py/)
  })

  it("strips quoted text before matching", () => {
    assert.equal(stripQuoted(`git commit -m "a -n b" -m 'c --no-verify'`), 'git commit -m "" -m ""')
  })

  it("strips heredoc bodies and keeps the command around them", () => {
    assert.equal(stripHeredocs("cat <<'EOF' > f\nbody\nEOF\necho done"), "cat <<EOF\necho done")
  })

  it("finds redirect and argument write targets but not a quoted '>'", () => {
    assert.deepEqual(writeTargets("cmd 2>&1 | tee log.txt; echo 'a > b' > \"x y.md\""), ["x y.md", "log.txt"])
  })
})

describe("protected path guard", () => {
  const cases = [
    ["docs/product/TRACEABILITY.md", "deny"],
    ["docs/product/TASKS.md", "deny"],
    ["docs/process/current-status.md", "deny"],
    ["docs/process/rule-register.md", "deny"],
    ["docs/testing/QUALITY_GATES.md", "deny"],
    ["tools/test-quality-baseline.json", "deny"],
    ["pnpm-lock.yaml", "deny"],
    [".env", "deny"],
    [".env.local", "deny"],
    [".git/config", "deny"],
    [".git/hooks/pre-commit", "deny"],
    [".claude/settings.local.json", "deny"],
    [".githooks/pre-commit", "ask"],
    ["AGENTS.md", "ask"],
    [".claude/settings.json", "ask"],
    ["tools/agent-guard/policy.mjs", "ask"],
    ["tests/agent-guard/guard.test.mjs", "ask"],
    [".codex/hooks.json", "ask"],
    [".codex/config.toml", "ask"],
    [".agents/hooks.json", "ask"],
    [".github/workflows/ci.yml", "ask"],
    [".github/rulesets/main.json", "ask"],
    [".github/CODEOWNERS", "ask"],
    ["docs/product/tasks/T0-041.yaml", "allow"],
    [".env.example", "allow"],
    [".agents/skills/unit-test-design/SKILL.md", "allow"],
    [".github/pull_request_template.md", "allow"],
    ["docs/process/rules/R-TEST-001.yaml", "allow"],
    ["docs/testing/gates/G-001.yaml", "allow"],
    ["apps/server/src/main.ts", "allow"],
    [".gitattributes", "allow"],
  ]
  for (const [p, expected] of cases) {
    it(`${expected}: ${p}`, () => assert.equal(file(p), expected))
  }

  it("accepts Windows separators and a leading ./", () => {
    assert.equal(file("docs\\testing\\QUALITY_GATES.md"), "deny")
    assert.equal(file("./pnpm-lock.yaml"), "deny")
  })

  it("folds absolute paths, dot segments and letter case before comparing (independent verification, B8)", () => {
    const root = process.cwd()
    for (const p of [
      `${root}/.claude/settings.local.json`,
      `${root}\\.claude\\settings.local.json`,
      "x/../.claude/settings.local.json",
      "./.claude/./settings.local.json",
      ".Claude/Settings.Local.json",
      ".ENV",
      "Docs/Product/TASKS.md",
    ]) assert.equal(file(p), "deny", p)
    assert.equal(file("agents.md"), "ask")
    assert.equal(file(`${root}/.github/workflows/ci.yml`), "ask")
    assert.equal(file("../outside.md"), "allow")
    assert.equal(file("docs/product/notes.md"), "allow")
  })

  it("folds the Windows path forms that reach the same file (review of the B8 fix)", () => {
    const { canonicalPath } = policy
    const win = "C:/Users/u/bp"
    for (const p of [
      ".claude/settings.local.json.", ".claude./settings.local.json", "docs/product/TASKS.md. ",
      "/c/Users/u/bp/.claude/settings.local.json", "\\\\localhost\\C$\\Users\\u\\bp\\.env",
      "\\\\?\\C:\\Users\\u\\bp\\.env", "C:.env",
    ]) assert.equal(policy.decidePath(p, win)?.decision, "deny", p)
    assert.equal(canonicalPath(".git./config", win), ".git/config")
    assert.equal(canonicalPath("/d/elsewhere/.env", win), null)
    assert.equal(canonicalPath("/c/Users/u/bp/notes.md", "/home/r/bp"), null)
  })

  it("decides edits through the hook for every path form, not only shell writes (review round 2)", async () => {
    const root = process.cwd()
    const win = /^[A-Za-z]:/.test(root)
    const forms = [`${root}/.claude/settings.local.json`, ".claude/settings.local.json.", "x/../.env"]
    if (win) {
      const bs = root.replaceAll("/", "\\")
      forms.push(`\\\\?\\${bs}\\.claude\\settings.local.json`, `\\\\localhost\\${bs[0]}$${bs.slice(2)}\\.env`,
        `\\\\?\\UNC\\localhost\\${bs[0]}$${bs.slice(2)}\\.env`, `${bs.slice(2)}\\.env`)
    }
    for (const f of forms) {
      assert.equal(decide("claude", { tool_name: "Write", tool_input: { file_path: f }, cwd: root })?.decision, "deny", f)
      const patch = `*** Begin Patch\n*** Add File: ${f}\n+x\n*** End Patch`
      assert.equal(decide("codex", { tool_name: "apply_patch", tool_input: { command: patch }, cwd: root })?.decision, "deny", f)
    }
    assert.equal(decide("claude", { tool_name: "Write", tool_input: { file_path: "../elsewhere/.env" }, cwd: root }), null)
  })

  it("checks shell writes to absolute and dotted paths", () => {
    const root = process.cwd()
    assert.equal(decideCommand(`Set-Content -Path '${root}\\.claude\\settings.local.json' -Value '{}'`)?.decision, "deny")
    assert.equal(decideCommand("echo {} > x/../.claude/settings.local.json")?.decision, "deny")
    assert.equal(decideCommand("cp a.json ./.CLAUDE/settings.local.json")?.decision, "deny")
  })

  it("names the command that regenerates a generated file", () => {
    assert.match(decidePath("docs/testing/QUALITY_GATES.md").reason, /build_views\.py/)
  })

  it("resolves paths against the event's working directory and ignores files outside the repository", () => {
    const write = (file_path, cwd) => decide("claude", { tool_name: "Write", tool_input: { file_path }, cwd })?.decision ?? "allow"
    assert.equal(write("../product/TASKS.md", `${process.cwd()}/docs/process`), "deny")
    assert.equal(write("/elsewhere/x.md", process.cwd()), "allow")
  })

  it("reads every file an apply_patch envelope touches", () => {
    const patch = "*** Begin Patch\n*** Update File: a.md\n*** Move to: docs/product/TASKS.md\n@@\n-x\n+y\n*** Add File: b.md\n+z\n*** Delete File: c.md\n*** End Patch"
    assert.deepEqual(patchTargets(patch), ["a.md", "docs/product/TASKS.md", "b.md", "c.md"])
  })
})

const hook = (harness, kind, input, env = process.env) => {
  const r = spawnSync(process.execPath, ["tools/agent-guard/hook.mjs", harness, kind], {
    input: typeof input === "string" ? input : JSON.stringify(input),
    encoding: "utf8",
    env,
  })
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, json: r.stdout ? JSON.parse(r.stdout) : null }
}
const claudeDecision = (r) => r.json?.hookSpecificOutput?.permissionDecision ?? "allow"

describe("who starts a factory run (FD-001 item 9)", () => {
  const { FACTORY_AGENT: _, ...session } = process.env
  const launched = { ...session, FACTORY_AGENT: "1" }
  const bash = (command) => ({ tool_name: "Bash", tool_input: { command } })
  const starts = ["pnpm factory run T0-095", "pnpm -s factory run T0-095", "node tools/factory/run.mjs run T0-095", "pnpm exec node tools/factory/run.mjs run T0-095", "cd ../factory-runner && pnpm factory run T0-095", "bash -c 'pnpm factory run T0-095'"]

  it("the founder's own Claude Code session may; an agent that a run launched may not", () => {
    for (const command of starts) {
      assert.equal(claudeDecision(hook("claude", "pre", bash(command), session)), "allow", command)
      assert.equal(claudeDecision(hook("claude", "pre", bash(command), launched)), "deny", command)
    }
  })

  it("a Codex session, which carries no mark the guard relies on, may not", () => {
    assert.equal(claudeDecision(hook("codex", "pre", bash(starts[0]), session)), "deny")
  })

  it("no session answers the founder's gates, merges or dispatches, also beside a run", () => {
    for (const command of ["pnpm factory approve T0-095", "pnpm factory revise T0-095 x", "node tools/factory/run.mjs approve T0-095", "pnpm exec node tools/factory/run.mjs revise T0-095 x", "pnpm factory run T0-095 && pnpm factory approve T0-095", "bash -c 'pnpm factory approve T0-095'", "bash <<'EOF'\npnpm factory approve T0-095\nEOF", "gh pr merge 3", "gh workflow run factory-merge.yml",
      'npx -c "node tools/factory/run.mjs run T0-1 && node tools/factory/run.mjs approve T0-1"', 'pnpm -c exec "node tools/factory/run.mjs run T0-1; node tools/factory/run.mjs revise T0-1 x"', 'npx -c "pnpm factory approve T0-1"',
      "pnpm.cmd factory approve T0-1", "corepack pnpm factory approve T0-1", "pnpm factory -- approve T0-1", "x=approve; pnpm factory $x T0-1", "bun tools/factory/run.mjs approve T0-1",
      "pnpm factory $(echo approve) T0-1", "pnpm factory `echo approve` T0-1", "x=approve; node tools/factory/run.mjs $x T0-1", "node --run factory -- approve T0-1", "corepack pnpm@12 factory approve T0-1", "bun run factory approve T0-1"])
      assert.equal(claudeDecision(hook("claude", "pre", bash(command), session)), "deny", command)
  })

  it("a skill that loads, a subagent and an agent with an empty mark do not start one", () => {
    const { json } = hook("claude", "skill", bash(starts[0]), session)
    assert.match(JSON.stringify(json), /deny/)
    assert.equal(claudeDecision(hook("claude", "pre", { ...bash(starts[0]), agent_id: "a1" }, session)), "deny")
    assert.equal(claudeDecision(hook("claude", "pre", bash(starts[0]), { ...session, FACTORY_AGENT: "" })), "deny")
  })

  it("no command removes the mark; setting or naming it is fine", () => {
    for (const command of ["env -u 'FACTORY_AGENT' claude -p go", "env -i claude -p go", "bash <<'EOF'\nunset FACTORY_AGENT\nclaude -p go\nEOF", 'echo "unset FACTORY_AGENT; claude" | bash', 'npx -c "unset FACTORY_AGENT; claude"', "${env:FACTORY_AGENT}=$null; claude", "Remove-Item Env:FACTORY_*",
"env -u FACTORY_AGENT claude -p go", "env --unset=FACTORY_AGENT claude -p go", "FACTORY_AGENT= claude -p go", "unset FACTORY_AGENT; claude -p go", "$env:FACTORY_AGENT=$null; claude -p go", "Remove-Item Env:\\FACTORY_AGENT", "bash -c 'unset FACTORY_AGENT; claude -p go'"])
      assert.equal(shell(command), "deny", command)
    for (const command of ["git grep FACTORY_AGENT", "git commit -m 'feat: set FACTORY_AGENT on launched agents'", 'git commit -m "guard: refuse env -u FACTORY_AGENT"', "FACTORY_AGENT=1 node --test x", "cat > notes.md <<'EOF'\n$env:FACTORY_AGENT = 1\nEOF"]) assert.equal(shell(command), "allow", command)
  })

  it("no agent writes a run record, inside the repository or out", () => {
    for (const f of [".factory/runs/T0-1/founder-plan.json", "../brand-platform/.factory/runs/T0-1/founder-plan.json", "C:\\x\\.factory\\runs\\T0-1\\Founder-Answers.json", ".factory/runs/T0-1/run.json", ".factory/runs/T0-1/plan.md", ".factory/x/../runs/T0-1/run.json"]) {
      assert.equal(file(f), "deny", f)
    }
    const F = ".factory/runs/T0-1/run.json"
    for (const command of [`echo {} > ${F}`, `echo {} &> ${F}`, `echo {} >| ${F}`, `bash -c "echo {} > ${F}"`, `(echo {} > ${F})`, `env tee ${F}`, `sudo cp a ${F}`, `ln -f a ${F}`, `curl -o ${F} file:///a`, `Set-Content -Path:${F} '{}'`, `node -e "require('fs').writeFileSync('${F}','{}')"`, `rm -r .factory/runs/T0-1`, `cat $(cp a ${F})`, "cp a founder-plan.json",
      "cd .factory/runs/T0-1 && echo {}>run.json", "cd .factory/runs && cd T0-1 && echo {} > run.json", "cd .factory && cd runs/T0-1 && cp a run.json", `cp a ${F} 2>&1`,
      `>${F}`, "cd .factory && cp a runs/T0-1/run.json", "cd .factory; echo {} > runs/T0-1/run.json", "cd .factory/runs/T0-1 && echo {} > run.json", `bash <<'EOF'\ncp a ${F}\nEOF`, `echo "cp a ${F}" | bash`, `git archive -o ${F} HEAD log`, "rg --pre ./x.sh a .factory/runs", "git grep -O./x.sh a -- .factory/runs", "ls .factory/runs | xargs rm", "find .factory/runs -delete", `for f in ${F}; do rm $f; done`, `sed -i s/a/b/ ${F}`, "Copy-Item a .factory\\runs\\T0-1\\run.json"])
      assert.equal(shell(command), "deny", command)
    for (const [command, cwd] of [["cp a run.json", "C:\\x\\.factory\\runs\\T0-1"], ["echo > run.json", "/x/.factory/runs/T0-1"], ["cp a runs/T0-1/run.json", "/x/.factory"]]) assert.equal(decideCommand(command, { cwd })?.decision, "deny", command)
    assert.equal(file(".factory./runs/T0-1/run.json"), "deny")
  })

  it("reading a run record, and text that names one, stay allowed", () => {
    for (const command of ["cat .factory/runs/T0-1/founder-plan.json", "cat .factory/runs/T0-1/run.json 2>/dev/null | jq '.steps[] | select(.cost > 1)' | tail -5", "cd .factory/runs && ls -la", "Get-Content .factory\\runs\\T0-1\\plan.md", "git commit -m 'fix: write founder-plan.json once'", "pnpm factory pending",
      "cd .factory/runs && ls 2>&1", "for f in .factory/runs/*; do cat $f 2>&1; done", "cat .factory/runs/T0-1/run.json 2>&1 | tail -3", "cd .factory/runs && ls; cd ../.. && pnpm test",
      "node tools/ci-local/run.mjs 2>&1 | tail -5", "node tools/ci-local/run.mjs > out.log", "pnpm test factory 2>&1 | tail", "pnpm factory 2>&1 | head", "pnpm factory > out.log",
      "git add a && git commit -m 'fix: guard `.factory/runs/`' && git push", "git commit -F - <<'EOF'\nfix: guard .factory/runs\nEOF", "pnpm test && grep -rn founder-plan.json tools | sort", "node --test --test-name-pattern 'founder-plan.json' tests/factory/runtime.test.mjs", "gh pr comment 3 --body 'see .factory/runs'",
      "sed -n 1,20p .factory/runs/T0-1/run.json", "cat .factory/runs/T0-1/run.json | python3 -m json.tool", "cat .factory/runs/T0-1/run.json > /tmp/copy.json", "find .factory/runs -name run.json", "for d in .factory/runs/*; do cat $d/run.json; done", "$r = Get-Content .factory\\runs\\T0-1\\run.json | ConvertFrom-Json; $r.steps"])
      assert.equal(shell(command), "allow", command)
    for (const f of ["docs/founder-planning.json", ".factory/garden/report.md", "tests/factory/runs.test.mjs"]) assert.equal(file(f), "allow", f)
  })

  it("every script under tools/ that launches an agent marks it", () => {
    const launches = readdirSync("tools", { recursive: true }).map(String).filter((f) => f.endsWith(".mjs")).flatMap((f) => {
      const text = readFileSync(path.join("tools", f), "utf8")
      return [...text.matchAll(/\b(?:spawn|execFile|exec)(?:Sync)?\(\s*["'`](?:claude|codex|antigravity)\b/g)].map((m) => ({ f, call: text.slice(m.index, m.index + 600) }))
    })
    assert.ok(launches.length >= 2, "gardening and the skill trigger checks are found")
    for (const { f, call } of launches) assert.match(call, /env: launchedEnv\(process\.env\)/, f)
  })
})

describe("Claude Code adapter", () => {
  it("denies a bypass command from Bash and from PowerShell", () => {
    for (const tool_name of ["Bash", "PowerShell"]) {
      const r = hook("claude", "pre", { tool_name, tool_input: { command: "git commit --no-verify" } })
      assert.equal(r.json.hookSpecificOutput.hookEventName, "PreToolUse")
      assert.equal(claudeDecision(r), "deny", tool_name)
    }
  })

  it("prints nothing for an allowed command", () => {
    assert.equal(hook("claude", "pre", { tool_name: "Bash", tool_input: { command: "pnpm test" } }).stdout, "")
  })

  it("checks Edit, Write, MultiEdit and NotebookEdit paths, absolute or relative", () => {
    const abs = `${process.cwd()}/docs/process/rule-register.md`
    for (const [tool_name, tool_input] of [["Edit", { file_path: abs }], ["Write", { file_path: "AGENTS.md" }], ["MultiEdit", { file_path: abs }], ["NotebookEdit", { notebook_path: abs }]]) {
      assert.notEqual(claudeDecision(hook("claude", "pre", { tool_name, tool_input, cwd: process.cwd() })), "allow", tool_name)
    }
  })

  it("asks for a protected file", () => {
    assert.equal(claudeDecision(hook("claude", "pre", { tool_name: "Edit", tool_input: { file_path: "AGENTS.md" } })), "ask")
  })
})

describe("Claude Code skill commands (PreSkillShellCommand)", () => {
  const skill = (input) => hook("claude", "skill", input)
  const event = (tool_name, command) => ({ hook_event_name: "PreSkillShellCommand", tool_name, tool_input: { command }, command_name: "x", command_source: "projectSettings", invoked_by: "claude" })

  it("blocks a bypass command a skill runs as it loads, in Bash and in PowerShell", () => {
    for (const tool_name of ["Bash", "PowerShell"]) {
      const r = skill(event(tool_name, "git commit --no-verify"))
      assert.equal(r.status, 0)
      assert.equal(r.json.hookSpecificOutput.hookEventName, "PreSkillShellCommand")
      assert.equal(claudeDecision(r), "deny", tool_name)
      assert.ok(r.json.hookSpecificOutput.permissionDecisionReason.length > 0)
    }
  })

  it("refuses, with the reason, a command it would ask a human about", () => {
    const r = skill(event("Bash", "git reset --hard HEAD~1"))
    assert.equal(claudeDecision(r), "deny")
    assert.match(r.json.hookSpecificOutput.permissionDecisionReason, /^Needs a human: /)
  })

  it("prints nothing for an allowed command", () => {
    assert.equal(skill(event("Bash", "git log -1")).stdout, "")
  })

  it("never answers allow, which this hook cannot give", () => {
    for (const command of ["git log -1", "git commit --no-verify", "git reset --hard HEAD~1", "pnpm test"]) {
      assert.notEqual(skill(event("Bash", command)).json?.hookSpecificOutput?.permissionDecision, "allow", command)
    }
  })

  it("refuses what it cannot check", () => {
    for (const input of ["not json", event("Read", "x"), { tool_name: "Bash", tool_input: {} }]) {
      const r = skill(input)
      assert.equal(r.status, 0)
      assert.equal(r.json.hookSpecificOutput.hookEventName, "PreSkillShellCommand")
      assert.equal(claudeDecision(r), "deny", JSON.stringify(input))
    }
    assert.equal(claudeDecision(hook("codex", "skill", event("Bash", "git log -1"))), "deny")
  })
})

describe("Codex adapter", () => {
  it("denies a bypass command", () => {
    const r = hook("codex", "pre", { tool_name: "Bash", tool_input: { command: "git push -f origin main" }, cwd: process.cwd() })
    assert.equal(r.json.hookSpecificOutput.permissionDecision, "deny")
    assert.ok(r.json.hookSpecificOutput.permissionDecisionReason.length > 0, "Codex ignores a denial without a reason")
  })

  it("turns ask into deny with an instruction, because Codex hooks cannot ask", () => {
    const patch = "*** Begin Patch\n*** Update File: AGENTS.md\n@@\n-a\n+b\n*** End Patch"
    const r = hook("codex", "pre", { tool_name: "apply_patch", tool_input: { command: patch }, cwd: process.cwd() })
    assert.equal(r.json.hookSpecificOutput.permissionDecision, "deny")
    assert.match(r.json.hookSpecificOutput.permissionDecisionReason, /^Needs a human/)
  })

  it("denies a patch that moves content into a generated file", () => {
    const patch = "*** Begin Patch\n*** Update File: notes.md\n*** Move to: docs/product/TASKS.md\n*** End Patch"
    assert.equal(hook("codex", "pre", { tool_name: "apply_patch", tool_input: { command: patch }, cwd: process.cwd() }).json.hookSpecificOutput.permissionDecision, "deny")
  })

  it("asks about a patch whose files it cannot read", () => {
    const r = hook("codex", "pre", { tool_name: "apply_patch", tool_input: { command: "*** Begin Patch\n*** Frobnicate: x\n*** End Patch" }, cwd: process.cwd() })
    assert.equal(r.json.hookSpecificOutput.permissionDecision, "deny")
    assert.match(r.json.hookSpecificOutput.permissionDecisionReason, /could not read which files/)
  })

  it("prints nothing for an allowed patch", () => {
    const patch = "*** Begin Patch\n*** Add File: apps/server/src/x.ts\n+x\n*** End Patch"
    assert.equal(hook("codex", "pre", { tool_name: "apply_patch", tool_input: { command: patch }, cwd: process.cwd() }).stdout, "")
  })
})

describe("Antigravity adapter", () => {
  const ag = (name, args) => hook("antigravity", "pre", { toolCall: { id: "t1", name, args }, cwd: process.cwd() })

  it("always answers with a decision and exit code 0", () => {
    const allowed = ag("run_command", { CommandLine: "pnpm test" })
    assert.equal(allowed.status, 0)
    assert.equal(allowed.json.decision, "allow")
    assert.equal(ag("run_command", { CommandLine: "git commit --no-verify" }).json.decision, "deny")
  })

  it("uses force_ask for a protected file, so a cached grant does not skip the question", () => {
    assert.equal(ag("edit_file", { Path: `${process.cwd()}/AGENTS.md`, Target: "a", Replacement: "b" }).json.decision, "force_ask")
    assert.equal(ag("write_file", { Path: `${process.cwd()}/docs/product/TASKS.md`, Content: "x" }).json.decision, "deny")
  })
})

describe("fails closed", () => {
  for (const harness of ["claude", "codex", "antigravity"]) {
    it(`${harness}: unreadable input is denied with exit code 0`, () => {
      const r = hook(harness, "pre", "not json")
      assert.equal(r.status, 0)
      const verdict = harness === "antigravity" ? r.json.decision : r.json.hookSpecificOutput.permissionDecision
      assert.equal(verdict, "deny")
    })
    it(`${harness}: an event without the expected field is denied`, () => {
      const r = hook(harness, "pre", { tool_name: "Bash", toolCall: { name: "run_command", args: {} }, tool_input: {} })
      const verdict = harness === "antigravity" ? r.json.decision : r.json.hookSpecificOutput.permissionDecision
      assert.equal(verdict, "deny")
      assert.match(r.stdout, /could not check this action/)
    })
  }

  it("an unknown harness is denied in the Claude Code format", () => {
    assert.equal(hook("other", "pre", "{}").json.hookSpecificOutput.permissionDecision, "deny")
  })
})

describe("credential stores", () => {
  it("a shell command that names a credential store is refused, a near miss is not", () => {
    for (const c of ["cat ~/.ssh/id_ed25519", "type C:\\Users\\u\\.ssh\\signing", "cat ~/.config/gh/hosts.yml", "cp ~/.git-credentials /tmp/x", "cat ~/.aws/credentials", "ls ~/.gnupg/", "cat ~/.docker/config.json", "cat ~/.pgpass"]) {
      assert.equal(shell(c), "deny", c)
    }
    for (const c of ["ssh-keyscan github.com", "cat ~/.ssh/known_hosts", "git log --oneline", "cat docs/security/ssh.md", "echo .sshd"]) assert.equal(shell(c), "allow", c)
  })
})

describe("settings changed during a session", () => {
  it("is not applied to the running session (exit 2), with the file named", () => {
    assert.deepEqual(configOutput({ source: "project_settings", file_path: "/r/.claude/settings.json" }), { stdout: "", stderr: "Settings changed during the session (/r/.claude/settings.json); the change applies only after a restart.", exitCode: 2 })
    const r = hook("claude", "config", { hook_event_name: "ConfigChange", source: "local_settings" })
    assert.equal(r.status, 2)
  })
})

describe("stop hook", () => {
  it("runs the hygiene check and the test-quality gate, the quick checks CI also runs", () => {
    assert.deepEqual(STOP_CHECKS.map((c) => c.args[0]), ["tools/check-hygiene.mjs", "tools/check-test-quality.mjs"])
    for (const c of STOP_CHECKS) assert.ok(existsSync(c.args[0]), c.args[0])
  })

  it("each harness's way of refusing to stop", () => {
    assert.deepEqual(JSON.parse(stopOutput("claude", "fix it").stdout), { decision: "block", reason: "fix it" })
    assert.deepEqual(stopOutput("codex", "fix it"), { stdout: "", stderr: "fix it", exitCode: 2 })
    assert.deepEqual(JSON.parse(stopOutput("antigravity", "fix it").stdout), { decision: "continue", reason: "fix it" })
    assert.equal(stopOutput("antigravity", null).stdout, "{}")
  })

  it("does not block while the test-quality gate cannot run yet (no TypeScript installed)", () => {
    if (testQualityGateCanRun()) return // after T0-010 the gate runs and the outputs above cover blocking
    for (const harness of ["claude", "codex", "antigravity"]) {
      const r = hook(harness, "stop", { hook_event_name: "Stop" })
      assert.equal(r.status, 0, harness)
    }
  })

  it("knows when the gate can run", () => {
    assert.equal(testQualityGateCanRun("/nonexistent-root"), false)
  })
})

describe("hook configuration", () => {
  const commands = (groups) => groups.flatMap((g) => (g.hooks ? g.hooks.map((h) => h.command) : [g.command]))
  const configs = {
    claude: [".claude/settings.json", (c) => c.hooks, ["Bash", "PowerShell", "Edit", "Write", "MultiEdit", "NotebookEdit"]],
    codex: [".codex/hooks.json", (c) => c.hooks, ["Bash", "apply_patch"]],
    antigravity: [".agents/hooks.json", (c) => c["agent-guard"], ["run_command", "write_file", "edit_file"]],
  }
  for (const [harness, [p, events, tools]] of Object.entries(configs)) {
    it(`${p} sends every shell and edit tool and the stop event to the guard`, () => {
      const e = events(JSON.parse(readFileSync(p, "utf8")))
      const pre = e.PreToolUse.find((g) => commands([g]).some((c) => c.endsWith(`hook.mjs" ${harness} pre`)))
      assert.ok(pre, `${p}: no PreToolUse hook runs the guard`)
      for (const tool of tools) assert.ok(new RegExp(`^(?:${pre.matcher})$`).test(tool), `${p}: matcher misses ${tool}`)
      assert.ok(commands(e.Stop).some((c) => c.endsWith(`hook.mjs" ${harness} stop`)), `${p}: no Stop hook`)
    })
  }

  it(".claude/settings.json sends every command a skill runs as it loads to the guard, and blocks when it fails", () => {
    const groups = JSON.parse(readFileSync(".claude/settings.json", "utf8")).hooks.PreSkillShellCommand ?? []
    const group = groups.find((g) => commands([g]).some((c) => c.endsWith('hook.mjs" claude skill')))
    assert.ok(group, "no PreSkillShellCommand hook runs the guard")
    for (const tool of ["Bash", "PowerShell"]) assert.ok(new RegExp(`^(?:${group.matcher})$`).test(tool), `matcher misses ${tool}`)
    const h = group.hooks.find((x) => x.command.endsWith('hook.mjs" claude skill'))
    assert.equal(h.type, "command")
    assert.equal(h.onFailure, "block", "a failing or timed-out hook must block the command")
    assert.notEqual(h.async, true, "an async hook cannot block")
  })

  it(".claude/settings.json blocks a tool call when the guard itself fails, and refuses settings changed mid-session", () => {
    const hooks = JSON.parse(readFileSync(".claude/settings.json", "utf8")).hooks
    const pre = hooks.PreToolUse.flatMap((g) => g.hooks).find((h) => h.command.endsWith('hook.mjs" claude pre'))
    assert.equal(pre.onFailure, "block", "Claude Code runs the tool when a PreToolUse hook crashes or times out unless onFailure is block")
    const config = hooks.ConfigChange?.find((g) => commands([g]).some((c) => c.endsWith('hook.mjs" claude config')))
    assert.ok(config, "no ConfigChange hook")
    for (const source of ["user_settings", "project_settings", "local_settings"]) assert.ok(new RegExp(`^(?:${config.matcher})$`).test(source), source)
  })

  it(".claude/settings.json denies irreversible commands and credential reads in every permission mode", () => {
    const deny = JSON.parse(readFileSync(".claude/settings.json", "utf8")).permissions.deny
    for (const rule of ["Bash(git checkout -- *)", "Bash(git restore *)", "Bash(git clean *)", "Bash(git stash drop *)", "Bash(gh pr merge *)", "Bash(npm publish *)", "Bash(pnpm publish *)", "Read(~/.ssh/**)", "Read(~/.config/gh/**)", "Read(~/.git-credentials)"]) {
      assert.ok(deny.includes(rule), rule)
    }
  })
})

describe("generated-file guard list", () => {
  it("names only views tools/build_views.py builds, and generators that exist", () => {
    // the views are built, never committed, so a fresh checkout has none of them (FD-010 item 2)
    const views = [...readFileSync("tools/build_views.py", "utf8").matchAll(/^ {4}"([^"]+)": \(/gm)].map((m) => m[1])
    assert.ok(views.length > 0, "the views are read from tools/build_views.py")
    for (const [p, command] of GENERATED) {
      assert.ok(views.includes(p) || existsSync(p), `${p} is guarded as generated but is neither a view nor a file`)
      const script = command.match(/tools\/[\w./-]+\.py/)?.[0]
      assert.ok(script && existsSync(script), `${p}: generator ${script} does not exist`)
    }
  })
})

describe("local CI override and pull request text (FD-012)", () => {
  it("refuses an agent that sets the person-only override for local CI, however it is written", () => {
    for (const c of ["CI_LOCAL_SKIP=1 git push -u origin feat/t0-041-x", "export CI_LOCAL_SKIP=1", "bash -c 'CI_LOCAL_SKIP=1 git push'", 'env "CI_LOCAL_SKIP=1" git push', "export 'CI_LOCAL_SKIP=1'; git push", '[Environment]::SetEnvironmentVariable("CI_LOCAL_SKIP","1")', "$env:CI_LOCAL_SKIP=1; git push"])
      assert.equal(shell(c), "deny", c)
  })

  it("lets an agent mention CI_LOCAL_SKIP without setting it", () => {
    for (const c of ['git commit -m "explain CI_LOCAL_SKIP=1"', "grep -rn CI_LOCAL_SKIP .githooks", "rg CI_LOCAL_SKIP docs"]) assert.equal(shell(c), "allow", c)
  })

  it("reads the title, body and branch a gh pr create or edit would send", () => {
    assert.deepEqual(policy.pullRequestWrites('cd x && PYTHONIOENCODING=utf-8 gh pr edit 94 -R o/r --body-file "C:/a b.md"'), [{ action: "edit", number: "94", title: null, body: null, bodyFile: "C:/a b.md", repo: "o/r", head: null, base: null, fill: false, dir: "x", writesBodyFile: false }])
    assert.deepEqual(policy.pullRequestWrites('gh pr create --base main --head chore/x --title="chore(x): y" -F b.md')[0], { action: "create", number: null, title: "chore(x): y", body: null, bodyFile: "b.md", repo: null, head: "chore/x", base: "main", fill: false, dir: null, writesBodyFile: false })
    assert.deepEqual(policy.pullRequestWrites("gh pr edit 94 --add-label ready"), [], "an edit that sends no text is not checked")
    assert.deepEqual(policy.pullRequestWrites("echo gh pr create; gh pr view 94"), [])
    assert.equal(policy.pullRequestWrites("gh pr create --fill")[0].fill, true)
    assert.equal(policy.pullRequestWrites("gh pr create --fill --title t --body-file b.md")[0].fill, false, "explicit text wins over --fill")
  })

  it("finds gh pr create and edit in every form gh and the shells accept", () => {
    const one = (c, o) => policy.pullRequestWrites(c, o)[0] ?? {}
    for (const c of ["gh pr new -t t -F b.md", "gh.exe pr create -t t -F b.md", '"C:/Program Files/GitHub CLI/gh.exe" pr create -t t -F b.md', "env GH_PAGER= gh pr create -t t -F b.md", "timeout 60 gh pr create -t t -F b.md", "if true; then gh pr create -t t -F b.md; fi", "bash -c 'gh pr create -t t -F b.md'", "gh pr create -tt -Fb.md", "gh pr create -t t -F=b.md"])
      assert.deepEqual([one(c).action, one(c).title, one(c).bodyFile], ["create", "t", "b.md"], c)
    for (const c of ["gh pr -R o/r edit 94 --body x", "gh -R o/r pr edit 94 --body x", "gh pr edit -R o/r 94 --body x"]) assert.deepEqual([one(c).number, one(c).repo], ["94", "o/r"], c)
    for (const c of ["gh pr edit --body-file b.md 94", "gh pr edit --add-label ready 94 -b x", "gh pr edit \\\n  94 --body x"]) assert.equal(one(c).number, "94", c)
    const ps = one('Set-Location C:\\w\\fd; gh pr edit 94 `\n  --body-file "C:\\Users\\u\\b.md"', { powershell: true })
    assert.deepEqual([ps.number, ps.bodyFile, ps.dir], ["94", "C:\\Users\\u\\b.md", "C:\\w\\fd"], "PowerShell keeps backslashes and joins backtick lines")
  })

  it("reads a body given through a heredoc, and notices a body file the same command writes", () => {
    assert.equal(policy.pullRequestWrites("gh pr create -t t --body \"$(cat <<'EOF'\nTask: FD-012\n\nWhy.\nEOF\n)\"")[0].body, "Task: FD-012\n\nWhy.")
    assert.equal(policy.pullRequestWrites("printf x > body.md && gh pr edit 94 --body-file body.md")[0].writesBodyFile, true)
  })

  const pr = (over) => ({ action: "create", number: null, title: "chore(factory): x", body: "Task: FD-001\n\nWhy.", bodyFile: null, repo: null, head: "chore/fd-001-x", base: "main", fill: false, dir: null, writesBodyFile: false, ...over })
  const fake = (answers = {}) => {
    const calls = []
    const exec = (command, args) => {
      calls.push([command, ...args])
      const key = `${command === "git" || command === "gh" ? command : "python"} ${args.find((a) => a.startsWith("tools/")) ?? args[0]}`
      return answers[key] ?? (command === "git" && args[0] === "rev-parse" && args[1] === "--show-toplevel" ? { status: 0, stdout: "/repo\n" } : command === "git" && args[0] === "diff" ? { status: 0, stdout: "tools/a.mjs\n" } : { status: 0, stdout: "ok" })
    }
    return { calls, exec }
  }

  it("runs CI's pull-request checks on the text, and refuses it with their errors", () => {
    const good = fake()
    assert.equal(pullRequestProblem(pr(), { cwd: "/repo", exec: good.exec }), null)
    const commit = good.calls.find((c) => c.includes("tools/check_commit.py"))
    assert.deepEqual(commit.slice(commit.indexOf("--pr-title"), commit.indexOf("--pr-title") + 2), ["--pr-title", "chore(factory): x"])
    assert.equal(commit[commit.indexOf("--branch") + 1], "chore/fd-001-x")
    const scope = good.calls.find((c) => c.includes("tools/check_pr_scope.py"))
    assert.ok(scope.includes("--paths-file"), "the scope check reads the changed files from a file, so a long list fits")
    const bad = fake({ "python tools/check_commit.py": { status: 1, stdout: "ERROR Task trailer 'FD-001 (x)' is not a task id" } })
    assert.match(pullRequestProblem(pr(), { cwd: "/repo", exec: bad.exec }), /CI's pull-request job would fail this pull request:\nERROR Task trailer/)
  })

  it("checks an edit against the pull request's current title and branch", () => {
    const view = { status: 0, stdout: JSON.stringify({ title: "chore(factory): old", body: "Task: FD-001", headRefName: "chore/fd-001-y", baseRefName: "main" }) }
    const edit = fake({ "gh pr": view })
    assert.equal(pullRequestProblem(pr({ action: "edit", number: "94", title: null, head: null, base: null, body: "Task: FD-001\n\nNew." }), { cwd: "/repo", exec: edit.exec }), null)
    const commit = edit.calls.find((c) => c.includes("tools/check_commit.py"))
    assert.equal(commit[commit.indexOf("--pr-title") + 1], "chore(factory): old")
    assert.equal(commit[commit.indexOf("--branch") + 1], "chore/fd-001-y")
    assert.match(pullRequestProblem(pr({ action: "edit", number: "94" }), { cwd: "/repo", exec: fake({ "gh pr": { status: 1, stderr: "no network" } }).exec }), /Could not read the pull request to check the edit \(no network\)/)
  })

  it("refuses text it cannot check, instead of letting it through", () => {
    const { exec } = fake()
    assert.match(pullRequestProblem(pr({ fill: true }), { cwd: "/repo", exec }), /--fill writes the title and body itself/)
    assert.match(pullRequestProblem(pr({ body: null, bodyFile: "-" }), { cwd: "/repo", exec }), /from stdin cannot be checked/)
    assert.match(pullRequestProblem(pr({ title: null }), { cwd: "/repo", exec }), /needs --title and --body-file/)
    assert.match(pullRequestProblem(pr({ body: null, bodyFile: "$B" }), { cwd: "/repo", exec }), /named through a variable/)
    assert.match(pullRequestProblem(pr({ body: null, bodyFile: "/nowhere/body.md" }), { cwd: "/repo", exec, platform: "linux" }), /is not at/)
    assert.match(pullRequestProblem(pr({ body: "$(cat <<EOF\n)" }), { cwd: "/repo", exec }), /holds a shell expansion/)
    assert.match(pullRequestProblem(pr({ body: null, bodyFile: "body.md", writesBodyFile: true }), { cwd: "/repo", exec }), /also writes the body file/)
  })

  it("runs the checks in the folder a cd moves the command to", () => {
    const { calls, exec } = fake()
    assert.equal(pullRequestProblem(pr({ dir: "/other/worktree" }), { cwd: "/repo", exec, platform: "linux" }), null)
    assert.equal(calls[0].join(" "), "git rev-parse --show-toplevel")
    const where = []
    pullRequestProblem(pr({ dir: "../wt" }), { cwd: "/repo/main", exec: (c, a, o) => { where.push(o.cwd); return exec(c, a, o) }, platform: "linux" })
    assert.equal(where[0], path.resolve("/repo/main", "../wt"))
  })

  it("reads Git Bash paths as Windows paths on Windows", () => {
    assert.equal(nativePath("/c/Users/u/body.md", "win32"), "C:/Users/u/body.md")
    assert.equal(nativePath("/tmp/b.md", "win32"), path.join(os.tmpdir(), "/b.md"))
    assert.equal(nativePath("/c/Users/u/body.md", "linux"), "/c/Users/u/body.md")
  })

  it("leaves another repository's pull request to that repository's CI", () => {
    const { calls, exec } = fake({ "git remote": { status: 0, stdout: "https://github.com/Brand-Plat/brand-platform.git\n" } })
    assert.equal(pullRequestProblem(pr({ action: "edit", number: "3", repo: "someone/else", title: "anything" }), { cwd: "/repo", exec }), null)
    assert.ok(!calls.some((c) => c.includes("tools/check_commit.py")))
    assert.notEqual(pullRequestProblem(pr({ title: "x", repo: "brand-plat/brand-platform" }), { cwd: "/repo", exec: fake({ "git remote": { status: 0, stdout: "git@github.com:Brand-Plat/brand-platform.git\n" }, "python tools/check_commit.py": { status: 1, stdout: "ERROR title" } }).exec }), null, "this repository named with -R is still checked")
  })

  it("refuses a failing gh pr command through the hook itself", () => {
    const event = (command) => ({ tool_name: "Bash", tool_input: { command }, cwd: process.cwd() })
    assert.equal(decide("claude", event("gh pr create --fill"))?.decision, "deny")
    assert.equal(decide("claude", event("gh pr new -t x --body \"$(cat body.md)\""))?.decision, "deny")
    assert.equal(decide("claude", event("gh pr view 94")), null)
  })

  it("would have refused the body that turned pull request 94 red, with CI's real check", () => {
    const real = (command, args, options) => (command === "git" || command === "gh" ? fake().exec(command, args) : spawnSync(command, args, { ...options, cwd: process.cwd(), encoding: "utf8" }))
    const python = existsSync(".venv/Scripts/python.exe") ? ".venv/Scripts/python.exe" : existsSync(".venv/bin/python") ? ".venv/bin/python" : "python3"
    const exec = (command, args, options) => real(command === "python3" ? python : command, args, options)
    assert.match(pullRequestProblem(pr({ body: "Task: FD-001 (factory/DECISIONS.md)\n\nWhy." }), { cwd: process.cwd(), exec }) ?? "", /Task trailer 'FD-001 \(factory\/DECISIONS\.md\)' is not a task id/)
    assert.equal(pullRequestProblem(pr(), { cwd: process.cwd(), exec }), null)
  })
})
