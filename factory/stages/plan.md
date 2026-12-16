# Stage: plan

Your final message is `plan.md`; the runtime saves it in the run record directory. It starts with this YAML front matter, then any prose the founder needs:

```yaml
task: T0-000
commit: <full SHA of main the plan is based on>
title: "<the pull request title, quoted: a commit subject such as docs(repo): record the decision>"
summary: "<two or three sentences for the pull request: what changes and why>"
criteria:
  - id: AC-1
    text: <one observable behaviour>
    source: <document path and heading, or the task's acceptance text>
    proof: <test file and test name, or the exact command>
    failsWhen: <the wrong change this proof would catch>
files: [<every path the change will create, edit or delete>]
openQuestions: [<question and the documents that disagree>]
```

1. Read the task row, every document its `requirements` cite, and the module's AGENTS.md, SPEC.md and TESTS.md when it has a module.
2. Cover every part of the task's `acceptance` and `verification` text with at least one criterion.
3. Prefer existing test cases from the module's TESTS.md; name them by their IDs.
4. List open questions instead of guessing. A plan with an open question stops at the `founder_plan` gate.
