# Stage: implement

Work in the task's worktree on its branch. Your final message is `implement.md`; the runtime saves it in the run record directory. You have no GitHub access: commit, and the runtime pushes.

1. On a return, read why the run came back (a failed gate's log, or the findings of the test audit or the review) and the run so far. Fix what sent the work back: the failed gate, each blocking finding of a test audit, each blocker and should-fix of a review. A test audit's notes did not send the work back: close one when a test alone does it, and leave the rest. Leave a review's notes: they go in the pull request for the founder (factory/DECISIONS.md, FD-017). Change nothing else, and commit the fix: a return that ends with neither a new commit nor a question for the founder stops the run.
2. Write every test the plan's `proof` fields name. Run them and record the command and the failing output: a test that passes before the change proves nothing.
3. Make the smallest change that makes them pass. Touch only the plan's `files`.
4. Run the gates that apply to the files you changed, from `docs/testing/gates/`.
5. Commit. After you end, the runtime runs every check verify runs on your commit. A failure comes back to you in this session as `Why the run came back`: fix it and commit again. `implement.md` lists each commit SHA, the failing run before the change and the passing run after it, command by command.

Ask the founder instead of guessing or going silent when you cannot or should not fix what the run came back for: the finding is wrong, two documents conflict, the plan is wrong, or a tool refused something the fix needs. Commit what is finished, leave no uncommitted change, and end your final message with exactly one line, `NEEDS FOUNDER: <what you need decided, with the evidence in short>`. The run pauses, not failed; the founder's answer comes back in your input, and the reviewers are given the answer but not your question. If the answer needs no change, say so and end normally without a commit.
