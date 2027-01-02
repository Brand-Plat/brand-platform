---
name: factory-loops
description: Use when adding or changing a factory stage, worker, scorer, gate wiring, transition or automation in the software factory, when designing a loop or scheduled run that acts without the founder watching, when a run keeps retrying or passes while the work is wrong, or when deciding what a run may do on its own.
---

# Factory loops

A factory run grinds toward whatever its done condition says. If the condition is vague, it spins. If the builder can touch what judges it, it can pass by loosening a test. If nothing stops it, it runs a wrong answer to the end. Every stage and automation is designed against those three failures. Source: adapted from Affaan Mustafa's ECC (MIT), skill loop-design-check, and Matt Pocock's software-factory (MIT).

## A done condition a machine can decide

Each stage ends on something a command can settle: an exit status, a `VERDICT:` line at a commit, a reconciliation. "Review it well" cannot end a loop; "every gate in tools-gate, docs-gate, workspace-gate and harness-gate exits 0 at this SHA" can. State with it what the run must not do to get there: change the plan's criteria, tests, fixtures, gates or thresholds that judge it (R-LOOP-001). Prefer a condition anchored outside the builder's work, such as a recorded baseline or a test written before the change, over "all tests pass", which a builder can satisfy by weakening tests.

## An independent judge and a brake

- **The judge is not the builder.** Verify reads exit codes with no agent judgement; the review and the test audit run in fresh contexts, and only a change that needs a review (FD-001 item 5) gets one, by a panel of fresh sessions on models from different providers, where any CHANGES REQUESTED fails the stage (FD-004 item 2). Agreement between agents is not proof, so no second review stage follows (FD-001 item 3). A stage never grades its own output (R-LOOP-002).
- **Every loop has a cap.** `loopLimit: 3` in factory.yaml: after three returns to implement, the run stops and hands over to the founder with the history. A new loop states its cap (R-LOOP-002); the plan review's is one round for the planner since the founder last spoke.
- **Some decisions stay human.** The founder_plan and founder_merge gates, and changes to payment, ledger, tax, stored value, permissions, authentication, privacy, fiscal records or migrations (AGENTS.md). No automation merges, moves money or changes a permission (R-LOOP-002).
- **Clarify before launch.** A run cannot ask mid-way; the plan is reviewed by another provider's model, and stops at founder_plan on open questions, on files that need the founder and on gaps the planner could not close, before code is written (FD-024).

## Before turning on a trigger

Answer these for any new automation, scheduled run or trigger (R-LOOP-003):
1. What triggers it?
2. What does it read and write (task files, branches, run records, GitHub)?
3. What does it trigger next?
4. Where does the founder re-enter?
5. What stops two runs doing the same work?

Start it throttled (one task at a time, a clock once a day) with founder review of every pull request, and open the throttle only as its record earns it. A repository without reliable gates gets its errors amplified by a loop, so build the gates first.

## Reviewing a stage

Send it back if any answer is yes: the exit condition is a judgement word; the stage that builds also judges; the only boundary is "tests pass"; it relies on asking a question mid-run; or the documents it reads (AGENTS.md, skills, worker files) are stale.

A change to the blueprint's edges is reviewed as a picture. Run `node tools/factory/statechart.mjs --write` and read the diff of [the state chart](../../../docs/process/factory-statechart.md): every return path, the stage each edge leaves from, and where the founder gates sit. G-079 fails while the chart is out of date (R-LOOP-004).

A factory change adds a gate, rule or decision as a file of its own (`docs/testing/gates/`, `docs/process/rules/`, `factory/decisions/`), never commits a view `tools/build_views.py` builds, and starts its branch from `origin/main`, never from another pull request's branch, so open pull requests never conflict over shared files (R-LOOP-005, G-002, G-001).

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | The factory runs locally (FD-001), one task at a time, with both founder gates. T0-112 to T0-116 add skill routing, checklist injection, scorers, scope and red-before-green checks and finding tracking; each is designed against R-LOOP-001 to R-LOOP-003. `factory:validate` checks the shape. |
| [A] | Production signals (alerts, incidents) may file tasks; each such source states what stops it filing the same task twice and starts throttled. |
| [B] | A second runner or harness joins; runs on different runners must not pick the same task. |
| [C] | Scheduled maintenance runs (dependency updates, flag removal reports from CFG-011) land as pull requests that still pass both founder gates. |
| [D] | Per-service pipelines: each service's loop has its own gates and cap. |
| [E] | No loop deploys to the offshore tier without the founder. |

## Project binding

- The factory: [factory.yaml](../../../factory/factory.yaml), [DECISIONS.md](../../../factory/DECISIONS.md), stages under `factory/stages/`, workers under `factory/workers/`, scorers under `factory/scorers/`. All of `/factory/` is founder-owned.
- Gates it reads: [gates/](../../../docs/testing/gates/README.md). Human review areas: AGENTS.md.
- Promoting findings to gates: `fitness-functions`, `mistake-proofing`. Plans reviewed before founder_plan: `plan-review`.
