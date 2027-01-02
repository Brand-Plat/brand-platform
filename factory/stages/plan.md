# Stage: plan

Your final message is `plan.md`; the runtime saves it in the run record directory. Its first line is `---`: nothing comes before the front matter and it is not in a code fence. The YAML front matter below ends with a second `---` line, then comes any prose the founder needs. Quote a value that holds `: ` or `#`, or write it as a block scalar (`|`).

---
task: T0-000
commit: <full SHA of main the plan is based on>
title: "<the pull request title, quoted: a commit subject such as docs(repo): record the decision, at most 72 characters; tools/check_commit.py checks it>"
summary: "<two or three sentences for the pull request: what changes and why>"
criteria:
  - id: AC-1
    text: <one observable behaviour>
    source: <document path and heading, or the task's acceptance text>
    proof: <test file and test name, or the exact command>
    failsWhen: <the wrong change this proof would catch>
files: [<every path the change will create, edit or delete>]
openQuestions: [<question and the documents that disagree>]
---

1. Read the task file, every document its `requirements` cite, and the module's AGENTS.md, SPEC.md and TESTS.md when it has a module.
2. Cover every part of the task's `acceptance` and `verification` text with at least one criterion.
3. Prefer existing test cases from the module's TESTS.md; name them by their IDs.
4. For a spike (`kind: spike`), the pull request is a draft that is never merged (factory/DECISIONS.md, FD-001 item 11). The plan's criteria name the evidence the spike's acceptance asks for and the report the founder decides from.
5. List every decision the change needs before any code is written: a dependency and its version, an API, file or data shape, a tool, a limit, a choice between two designs. A decision the documents settle goes into a criterion with its source. One they do not settle is an open question. Implement should never have to stop and ask the founder something the plan could have asked (factory/DECISIONS.md, FD-003; spike S-001 stopped four times in implement for decisions like these).
6. No agent may edit `.github/workflows/`, `.github/rulesets/`, `.github/CODEOWNERS`, `.githooks/`, `tools/agent-guard/`, `tests/agent-guard/`, the root `AGENTS.md` or the agents' settings. When the change needs one, list the file in `files` and put the exact lines in the prose, under `## For the founder to commit`. A new file that defines a check or sits at the repository root also needs an owner line there when `.github/CODEOWNERS` has none for it (G-069). The founder commits them to the branch before approving.
7. List open questions instead of guessing. A plan with an open question stops at the `founder_plan` gate.
8. A fresh session on another provider's model then tries to break the plan (`factory/stages/plan-review.md`). When its gaps come back to you, answer each one in the plan: change the criterion, add the file, or ask in `openQuestions`. When a gap is wrong, show why in the prose, with the command or the quoted words. You get one such round; then the founder decides. Send the whole plan again, not only the changes.
