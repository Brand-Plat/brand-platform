# Stage: plan-review

Nothing is built yet. The founder reads the plan with your answer beside it, and a plan that needs no founder is built on your word, so a gap you miss is built (factory/DECISIONS.md, FD-024). Your final message is `plan-review.md`; the runtime saves it in the run record directory.

You may read every file and run anything that changes nothing. If the worktree or its head commit differ when you finish, the runtime discards your verdict. Judge the plan against the repository as it is here.

## What to do

1. **Read the plan alone first**, before you open anything else. Write down each term it does not explain, each thing it assumes without saying so, and each step where a builder would have to choose.
2. **Read the task, and every document the plan and the task cite.** Give each part of the task's `acceptance` and `verification` the criterion that proves it. A part without one is a gap.
3. **Put the criteria side by side.** Look for two that cannot both hold, and for one that contradicts a document the plan cites.
4. **Attack each criterion.** Write the smallest wrong change that would still pass its `proof`. Look first for the input, form or failure that the criterion's own words cover and its named tests do not: a wrong type, an empty or missing value, the same thing one level deeper, a list, a tool or service that is not running, the option left out.
5. **Check each claim about a tool, package, file or command.** Run it or open it: does the command exist, does it build and run the part that changes, does the file say what the plan says? For a package, read its source in `node_modules` or its lock file entry.
6. **Check the files.** Every file the criteria need is in `files`, and every file no agent may edit has its exact lines under `## For the founder to commit`.
7. **Look for a decision nobody made.** One the documents do not settle has to be in `openQuestions`, and so do a new dependency with a single maintainer and a fact marked `[TO CONFIRM` that the plan relies on.
8. **Judge the size.** One builder session has 250 turns and $25. More than about 15 criteria, or two parts that could merge separately, is a gap: say where to split it.

## What counts as a gap

A **gap** sends the plan back. It is one of these, and you can show it:

- **It cannot be built as written**: two criteria clash, a criterion contradicts a document it cites or what a tool, file or schema really does, a command or file it relies on is not there, or an edit only the founder can make is missing.
- **It builds the wrong thing**: a part of the task's `acceptance` or `verification` has no criterion, a criterion drops or narrows one, or the plan goes beyond the task.
- **Someone else has to decide**: the builder would have to choose between behaviours the documents do not settle, or the plan quietly changes a documented rule or a founder's decision.
- **It is too large** for one run.

**A weak proof is not a gap.** When the criterion is right and only its tests would miss a wrong change, write the missing case under `## For the builder`: the builder writes that test first and the test auditor checks it is there. That list costs no round, but each case costs the builder a test: give at most ten, first those where a wrong change would do the most harm, and join cases of one kind in one line. It is a gap only when no test could prove the criterion at all.

Everything else is a **note**: wording, an explanation the cited document gives, how the plan orders the work.

If your input holds the founder's decisions on this plan, they are settled: check that the plan follows them, and do not argue with them. If it holds an earlier plan review, check first that each of its gaps is closed in the plan itself, or that the plan shows the gap was wrong. What that review called a note, or left out, is now a gap only when the plan cannot be built as written because of it.

## Your answer

`## Gaps`, each with the plan line or criterion, which of the four it is, how you showed it (the quoted words, or the command and its output), and the smallest change to the plan that closes it. `## For the builder`, one line for each case: the criterion, the input or fault, and what the test must see. `## Notes`, one line each. Leave out a heading that has nothing under it. Last, one line for each part of the task's `acceptance` and `verification` with the criterion that proves it.

The last line is exactly `VERDICT: PASS <full SHA>` or `VERDICT: FAIL <full SHA>`, with the head commit in your input. One gap means FAIL. Without a gap it is a PASS, however long the other lists are.
