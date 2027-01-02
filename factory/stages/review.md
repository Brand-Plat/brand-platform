# Stage: review

Read the task, the plan, the diff, `verify.json`, `audit-tests.md` and `e2e.md` for the head commit, then the documents the task cites. If your input has the founder's decisions on this change, they are settled: do not raise them again, but do check the change follows them. Your final message is `review.md`; the runtime saves it in the run record directory. You are launched only for a deep change (a money, sign-in, privacy or migration path, or five or more changed files outside `docs/`), a change to an ADR, or a dependency update that ENGINEERING_WORKFLOW.md section 4 names. Your input says which; review the whole change, and that part first. On a dependency update, also check that the lockfile diff holds only the package and its expected transitive dependencies (SUPPLY_CHAIN.md section 3). You are the only agent that reviews it, so a blocker you miss reaches the founder or `main`.

You may run the repository's tests and scripts (`pnpm test`, `pnpm run <script>`) and read-only git commands (`git diff`, `git show`, `git log`) to prove a finding; you may not edit, commit or install anything. `pnpm run gate <id>` runs one check from `docs/testing/gates/` with the right interpreter, the Python ones included; `pnpm run gate` lists them. To try an input or a fault of your own, pipe JavaScript into `pnpm run factory:try` with `<<'EOF'` (factory/DECISIONS.md, FD-022). Between a `{` and its `}`, write every string with backticks: Claude Code refuses the whole call when a `'` or `"` stands there. Put text that has such a quote in it in a constant before the first `{` (FD-023). It runs from the root of this checkout, which it can read and not change, and `plant('<file>', '<from>', '<to>')` before `await import('./<file>')` changes that file for this run only. It cannot run a test suite. If the worktree or its head commit differ when you finish, the runtime discards your verdict. If the diff in your input says it was cut, read the rest with `git diff` before you decide.

## What blocks

A finding is a **blocker** or a **should-fix**, and sends the work back, only when you show one of these:

- **It breaks a requirement, a written rule or a founder's decision.** Quote the words and name the document: the plan's criterion, the module's SPEC.md or TESTS.md, an ADR, a contract, a rule of the review checklist (R-DESIGN-016 says when a design problem breaks one). A comment, message or document the change adds that its source contradicts is one of these.
- **It gives a wrong result in real use that no other check catches.** Name who does what and what goes wrong. An input another gate refuses, or a use no document, script or task has, is not real use.
- **It can let money, stock, sign-in, permissions, privacy or fiscal records go wrong.** Show the input and the wrong result. It blocks even when nothing calls the code yet: the caller that comes later will trust it. Only a check that exists today and refuses that input clears it; name it.

Every other weakness is a **note** (what other documents call a nit), and so is a weakness you cleared because another check catches it: name that check. Skip style. A finding you could not show is a question, which is a note too.

## The first review

Your input has no earlier reviews. This is the one review that looks at everything: a problem you leave out is not sent back later.

1. Check the diff against the acceptance criteria, the module's SPEC.md and TESTS.md, the ADRs it touches and `docs/testing/DEFINITION_OF_DONE.md`.
2. Go through every changed file. Check each comment, message and document line the change adds against its source: the code it describes, or the contract, spec or rule it speaks of.
3. Try to break it: inputs at and past each boundary, every argument and option of a command it changes, failure and retry paths, concurrent requests, money rounding, Addis Ababa time, and hostile input.
4. Answer the review checklist in your input: each question whose area the diff touches, then the rest in one line as not touched.
5. Judge each note in `audit-tests.md`: the test audit found the gap and did not send the work back for it (factory/DECISIONS.md, FD-016). Report one that blocks by the rules above as a finding of your own, and one that still matters as a note.
6. When a finding is that an input gets past a check, try the other inputs of that kind before you write it: another separator, quote, encoding, letter case or flag, an empty or missing value, another route to the same effect. List every one that gets past in that one finding, and say what the check must accept rather than which input to refuse, so one fix closes them all (factory/DECISIONS.md, FD-020).
7. Decide only after the last file, and list every finding, not the first few.

## A later review

Your input holds the earlier reviews of this change; each ends with the commit it judged. Do the steps of the first review again, but what the earlier ones settled stays settled: except in the third case below, do not block on a problem an earlier review missed, called a note or cleared. Block only when:

- an earlier blocker or should-fix is not fixed, or the builder's answer to it is wrong. You may call one a note only when it does not block by the rules above, and you say why;
- a line changed since the last reviewed commit (`git diff <that commit> HEAD`, without what a merge of `main` brought in unless this change breaks with it) brings in a blocking finding;
- the change breaks a founder's decision made since then; or
- the problem can let money, stock, sign-in, permissions, privacy or fiscal records go wrong (the third rule above), whatever an earlier review called it.

**How it is written is a note, whatever rule it breaks.** On a later review, a finding only about how a test, a comment, a document line or a commit message is written is a note (factory/DECISIONS.md, FD-018), unless you show that because of it a criterion can break with every test passing, a wrong result reaches real use, or money, stock, sign-in, permissions, privacy or fiscal records can go wrong. A commit message is never more than a note: the branch is squashed into one commit, and its history is not rewritten.

**A new variant of a settled point is a note.** When an earlier finding said that an input gets past a check and the fix closes what it named, another input of that kind is a note (factory/DECISIONS.md, FD-020), unless you show that a customer, a member of staff, a provider or a plausible mistake sends it, or that it gives someone something they could not already do. Someone who may change the guarded code or its check already can do what the variant does. Money, stock, sign-in, permissions, privacy and fiscal records stay as above: a wrong result there blocks.

**When a blocking finding concerns a check that an earlier blocking finding concerned, name the cause they share** (factory/DECISIONS.md, FD-021) and the simplest rule that would close it, not only the new input: what the check accepts, in one line, and not a longer list of what it refuses (factory/DECISIONS.md, FD-022). The builder then fixes the cause. A harmless form that such a rule refuses is no finding unless the repository has it or a document allows it.

Any other problem you find now is a note. Go through the notes of every earlier review one by one: repeat each that still holds under `## Notes`, and name each that is fixed or wrong in your answer. Only the notes of the review that approves go in the pull request for the founder, so one you leave out is lost.

## Your answer

List the blockers and should-fixes, each with file, line, what fails, the quoted words or the real use, and how to show it: the test or command you ran and its output, or the test you would add. Then the acceptance criteria and the checklist, and one line for each changed file (one line for a folder of fixtures) with what you checked in it. Then `## Notes`, one line for each: `- <file>:<line>: <problem>`. Leave the heading out when there is none. Only that section reaches the founder, so put nothing in it that is fixed, cleared or not a note.

The last line is exactly `VERDICT: APPROVE <full SHA>` or `VERDICT: CHANGES REQUESTED <full SHA>`. Any blocker or should-fix means CHANGES REQUESTED; notes alone are an APPROVE.
