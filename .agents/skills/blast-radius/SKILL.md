---
name: blast-radius
description: Use when asking what a change could break elsewhere, before approving a small diff you don't trust, when reviewing a change to money, stock, identity, a contract, a migration or a shared module for correctness, when writing a blocker or should-fix finding, or when answering review findings as the implementer.
---

# Blast radius

Listing a change's callers is the easy part; grep does it in a second. The breakage that ships is in what grep misses: a mobile client reading the same JSON, rows an older version wrote, a sweeper running between two statements. And a confident write-up reads the same whether or not it is true, so the parts that matter are proven by running code. Source: adapted from Lauren Tan's pstack (cursor/plugins, MIT), skills blast-radius and interrogate. `design-review` judges design quality; this skill judges what the change breaks.

## Find the one fact it is safe because of

Most risky-looking changes are safe because of a single fact: "this query only reads rows the caller owns", "the new enum value is only written after every reader ships". Find it, then prove it as far down this ladder as is cheap, and say where you stopped (R-BLAST-001):

1. **Claimed.** Worth nothing alone.
2. **Cited.** A real file and line, or the library's own source at the pinned version.
3. **Walked.** The failure traced step by step and shown not to arrive.
4. **Run.** A test or script that calls the real code and fails loudly if the fact is false.
5. **Reproduced.** Seen in the running app (`app-verification`).

Changes to money, stock, identity, contracts, migrations and shared modules need step 4. Mark anything short of it as unproven.

## Look where grep stops

Check every reader of what changed, not only its callers (R-BLAST-002):

| What changed | Who else reads it |
|---|---|
| Zod contract or response field | the storefront and back office through the generated client, mobile from Stage B, OpenAPI consumers, the contract compatibility check (G-019) |
| Event or job payload | every consumer in `EVENTS.md`, rows already in `core.outbox` and the job queue written by the previous version |
| Column or table | other queries in the module, reports and Metabase on the replica, the search projection, migrations still to run |
| Config key or feature flag | `CONFIG_CATALOGUE.md`, every environment's defaults, the stage and kill-switch flags |
| Transaction or lock order | the sweeper, webhook handlers and retries that run in between; ADR-0048's lock order |

Then rate each risk by how likely and how costly it is. List the risks you confirmed, and separately the ones you checked and cleared with why. Cite real lines; "no other reader found" with the search you ran is an answer, and an invented caller never is.

## Findings that can be shown

A finding blocks only if someone can see it fail (R-BLAST-003):
- **Reviewer.** Every blocker and should-fix says how to show it: the test to add (inputs, expected, actual), or the command and what it prints. The review stage is read-only, so write the test in the finding for the implementer to commit.
- **Implementer.** For each finding, first add its test and watch it fail, then fix. A finding you cannot make fail is answered with the attempt (the test you wrote and what it printed), never dropped without a word.
- **Agreement.** Another agent agreeing is not proof. The failing test is.

## Receiving findings

Check each finding against the code before acting on it (R-BLAST-004). If it is wrong for this codebase, answer with the evidence: the test that passes, the line that already handles it. If it suggests work beyond the task (a "while you're here" feature, extra configurability), record it as a backlog note and leave it out of the change. Never agree to a finding you have not verified, and never apply one you do not understand; ask in the run report instead.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Readers are the server modules, the imported storefront (T0-017) and stored outbox and queue rows. Findings carry their test (R-BLAST-001 to R-BLAST-003). |
| [A] | The back office and warehouse app read the same contracts; production data written by earlier releases is a reader too, so check migrations and parsers against it. |
| [B] | Mobile clients in the field run old versions for months: a contract change is checked against the oldest supported app version. The second payment provider reads the same intent states. |
| [C] | Search, analytics and change data capture read columns and events; a rename breaks them silently. |
| [D] | An extracted service is a reader over the network: timing and partial failure join the list. |
| [E] | The offshore public tier reads replicated data; check what crosses the border. |

## Project binding

- Review stage: [review.md](../../../factory/stages/review.md), which runs only on a change that needs a review ([ENGINEERING_WORKFLOW.md](../../../docs/process/ENGINEERING_WORKFLOW.md) section 4). Contracts and events: `packages/contracts` (T0-022), [EVENTS.md](../../../docs/architecture/EVENTS.md).
- Compatibility rules: `schema-evolution`. Design quality: `design-review`. Running the app: `app-verification`.
