# Quality-gate catalogue

The single list of every automated check, when it runs and whether it blocks: one file per gate, named by its id (`G-079.yaml`), so two pull requests that each add a gate never change the same file (factory/decisions/FD-010.md). `python3 -I tools/check_gates.py` checks every file; `python3 -I tools/build_views.py` renders the table in `docs/testing/QUALITY_GATES.md`, which is built, not committed.

A new gate takes the next free id. If two pull requests pick the same one, git reports a conflict on that file and the later pull request takes the next id.

| Field | Meaning |
|---|---|
| `id` | G-NNN, never reused, and the file's name |
| `gate` | what the gate protects, in plain words |
| `tool` | the program that decides |
| `command` | the exact command; status `exists` means it runs from the repository root today |
| `when` | one or more of: hook, pr, merge, nightly, weekly, monthly, release, deploy, stageGate |
| `blocking` | yes = a failure stops the merge, release or stage gate; no = reported only (`note` says why) |
| `owner` | the task that makes the gate run where `when` says (builds it if it does not exist), or for a factory gate its decision |
| `status` | exists or planned |
| `proof` | the failing fixture or acceptance check that shows the gate can fail |
| `source` | the document that requires the gate |
| `ci_job` | for an existing pull-request gate, the job in `.github/workflows/ci.yml` that runs it |
| `ci_step` | optional: `catalogue` when CI takes the command from this file (`node tools/factory/gate.mjs --job <ci_job>`), so adding the gate changes no workflow. Use it in `workspace-gate`, which has Node, the workspace and Python, for a new gate that needs no setup of its own (FD-024) |
| `replacedBy` | optional: the gate that replaces this one when its task lands |
| `fix` | required when status is exists: how to fix the cause when the gate fails; a bypass appears only after "never" (FD-007) |
| `note` | optional: why a gate does not block |
