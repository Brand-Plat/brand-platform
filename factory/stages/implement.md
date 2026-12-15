# Stage: implement

Work in the task's worktree on its branch. Then write `implement.md` in the run record directory.

1. On a return, read the failure in the run record first. Fix that and nothing else.
2. Write every test the plan's `proof` fields name. Run them and record the command and the failing output: a test that passes before the change proves nothing.
3. Make the smallest change that makes them pass. Touch only the plan's `files`.
4. Run the gates that apply to the files you changed, from `docs/testing/quality-gates.yaml`.
5. Commit. `implement.md` lists each commit SHA, the failing run before the change and the passing run after it, command by command.
