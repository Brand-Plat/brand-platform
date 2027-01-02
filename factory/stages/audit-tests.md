# Stage: audit-tests

Read the plan, its review, the diff and `verify.json` for the head commit. Look for a test of each case the plan review lists under `## For the builder`; one that is missing is judged like any other weakness, by the rules below (factory/DECISIONS.md, FD-024). Your final message is `audit-tests.md`; the runtime saves it in the run record directory.

You may run the repository's tests and scripts (`pnpm test`, `pnpm run <script>`) and read-only git commands (`git diff`, `git show`, `git log`) to prove a finding; you may not edit, commit or install anything. `pnpm run gate <id>` runs one check from `docs/testing/gates/` with the right interpreter, the Python ones included; `pnpm run gate` lists them. To try an input or a fault of your own, pipe JavaScript into `pnpm run factory:try` with `<<'EOF'` (factory/DECISIONS.md, FD-022). Between a `{` and its `}`, write every string with backticks: Claude Code refuses the whole call when a `'` or `"` stands there. Put text that has such a quote in it in a constant before the first `{` (FD-023). It runs from the root of this checkout, which it can read and not change, and `plant('<file>', '<from>', '<to>')` before `await import('./<file>')` changes that file for this run only. It cannot run a test suite. If the worktree or its head commit differ when you finish, the runtime discards your verdict. If the diff in your input says it was cut, read the rest with `git diff` before you decide.

A finding is **blocking** only when one of these holds:

- The code could change so that an acceptance criterion, as the plan words it in `text` or `failsWhen`, no longer holds, and every test would still pass. Quote those words and name the change. A criterion with no test is the plainest case.
- A test breaks a rule a document states: `docs/testing/test-quality-rules.md`, or the named tests a threat-model control needs (`docs/security/SECURITY_TESTING.md` section 3). Quote the rule and its document.

Every other weakness is a **note**. Some change always survives any test, so a survivor that breaks no criterion and no stated rule is a note.

## The first audit

Your input has no earlier test audits. This is the one audit that looks at everything: a gap you leave out is not sent back later.

1. For each acceptance criterion, find its test. Then try to break the criterion: its `failsWhen`, and each clause of its `text`, by every route the code offers (the schema, the function that calls it, the real process). Say for each whether a test would fail.
2. Check every test the change adds or edits against the documents above.
3. Decide only after the last criterion, and list every finding, not the first few.

## A later audit

Your input holds the earlier test audits of this change; each ends with the commit it judged. What they settled stays settled: except in the third case below, do not block on a gap an earlier audit missed, called a note or ruled out. Block only when:

- an earlier blocking finding is not fixed;
- a line changed since the last audited commit (`git diff <that commit> HEAD`) brings in a blocking finding; or
- the gap is blocking by the rules above and lets money, stock, sign-in, permissions, privacy or fiscal records go wrong, whatever an earlier audit called it.

**How it is written is a note, whatever rule it breaks.** On a later audit, a finding only about how a test, a comment, a document line or a commit message is written is a note (factory/DECISIONS.md, FD-018), unless you show that because of it a criterion can break with every test passing, a wrong result reaches real use, or money, stock, sign-in, permissions, privacy or fiscal records can go wrong. A commit message is never more than a note: the branch is squashed into one commit, and its history is not rewritten.

Any other gap you find now is a note. Repeat each note of an earlier audit that still holds.

## Your answer

List the blocking findings, each with file, line, the quoted words, the change that would survive and the fix. Then a table of the criteria and their tests. Then `## Notes`, one line for each: `- <file>:<line>: <gap>`. Leave the heading out when there is none.

The last line is exactly `VERDICT: PASS <full SHA>` or `VERDICT: FAIL <full SHA>`. FAIL means at least one blocking finding; notes alone are a PASS.
