# Stage: handoff

Deterministic: the runtime's own code runs this stage. The Definition of Done check it runs is `pnpm factory done`, which T0-096 builds; until then this stage records that the check does not exist yet and asks the founder.

On the merged commit, run the Definition of Done check for the task and record its result in `handoff.md` in the run record directory, with the next task (`tools/tasks/next.py`) and anything the founder must decide.
