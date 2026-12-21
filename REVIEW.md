# REVIEW.md

What a reviewer of this repository reports, whether it is the factory's review panel, Claude Code review on GitHub or a person. The rules come from `docs/testing/DEFINITION_OF_DONE.md` and the review questions in `docs/process/rule-register.yaml`. This file only sets what to report.

- **Report what a check cannot see.** Wrong behaviour against the task's acceptance criteria or the module's SPEC.md, a missing or weak test, a money, stock, sign-in or privacy path that can fail, and a change that breaks something outside the diff. Each finding names a file and line and the test or command that shows it.
- **Skip what CI decides.** Formatting, import order, naming, lint, types, module boundaries (`pnpm test:arch`), personal data in logs (G-075), commit format and a fix without a test (G-001), and edits to applied migrations (G-074). If one of these slipped through, report the gate as broken, not the line.
- **At most five nits,** the ones that most help the next reader. A nit never blocks.
- **A finding you could not show is a question,** not a blocker.
- **Repeated findings become checks.** When the same finding shows up on a second pull request, say so. The weekly gardening run (`pnpm factory:garden`) turns it into a lint, a test or a type.
