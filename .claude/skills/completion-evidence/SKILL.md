---
name: completion-evidence
description: Use when about to say work is done, fixed, passing or ready, before committing, opening or updating a pull request, before writing a run's final report or handoff, when relaying a subagent's or another session's result, or when a task is only to verify that acceptance criteria are met.
---

# Completion evidence

"Should pass now" has shipped more broken changes than any bug class. A claim of done is a claim about the world, so it rests on output produced at the current commit, not on memory, a previous run or someone's report. Source: adapted from Jesse Vincent's superpowers (MIT), skill verification-before-completion, and Julius Brussee's caveman (MIT), skill verify-and-stop.

## What each claim needs

| Claim | Evidence that counts | Not enough |
|---|---|---|
| Tests pass | the command's output with counts, 0 failures, at this commit | an earlier run, "should pass" |
| A gate is green | the gate command and its exit status | a related gate passing |
| Bug fixed | the red loop from `diagnosing-bugs` now green | code changed, assumed fixed |
| Regression test works | seen failing without the fix, passing with it | passing once |
| Docs regenerated | the generator run and `git diff` of its output | edited by hand |
| A subagent or session did it | the diff, files or branch it left, checked | its summary |
| Acceptance met | each criterion with its command | tests passing overall |

(R-DONE-001)

## Report every criterion

For each acceptance criterion of the task (the plan's `criteria`, or the task row's `acceptance` and `verification`), report one of four states with its command (R-DONE-002):
- **pass**: the command ran at this commit and showed it;
- **fail**: with the output;
- **not run**: why (it costs a model run, needs a device, belongs to the founder) and who runs it;
- **blocked**: what is missing.

A check left out of the report reads as passed, so name the ones you skipped. Reuse a result only if nothing it covers changed since it ran. Run the focused check first, then the wider gates.

## Then stop

When every criterion passes, the work is done. Polish, extra cleanup or tests the task did not ask for go to a backlog note, not into this change (`tidying`). The report says what was proven and what risk remains, in that order.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Every task's `verification` field names its commands; the factory's verify stage records them in `verify.json`. Founder-run steps (trigger evals, drills) are reported as not run and recorded in VERIFICATION_LOG.md when done (R-DONE-001, R-DONE-002). |
| [A] | Release evidence: a deploy is done when the smoke tests and health checks pass on the deployed release, not when the pipeline finishes (`production-readiness`). |
| [B] | Mobile: done includes the build installed and driven on a device class from the supported list. |
| [C] | Data changes: done includes the reconciliation between derived data and PostgreSQL. |
| [D] | A service change is done when its contract tests pass against its consumers. |
| [E] | Switchover work is done only with a recorded drill. |

## Project binding

- Task fields: [tasks.yaml](../../../docs/product/tasks.yaml) (`acceptance`, `verification`). Plan criteria: [plan.md](../../../factory/stages/plan.md). Recorded results: [VERIFICATION_LOG.md](../../../docs/testing/VERIFICATION_LOG.md). Definition of done: [DEFINITION_OF_DONE.md](../../../docs/testing/DEFINITION_OF_DONE.md).
- Running the app: `app-verification`. Proving a bug fix: `diagnosing-bugs`.
