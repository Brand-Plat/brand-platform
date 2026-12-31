# Stage: handoff

Deterministic: the runtime's own code runs this stage. The Definition of Done check it runs is `pnpm factory done`, which T0-096 builds; until then this stage records that the check does not exist yet and asks the founder.

On the merged commit, run the Definition of Done check for the task and record its result in `handoff.md` in the run record directory, with the next task (`tools/tasks/next.py`) and anything the founder must decide.

When a run ends or stops, the runtime writes `retro.md` in the run record directory from the record itself: where the time and money went, what sent work back, every stop and the slowest checks (factory/DECISIONS.md, FD-018). The session that watched the run reads it and proposes the factory change each repeated or large cost asks for; the founder decides.

When the run then ends, the runtime removes the task's worktree, its local branch and its branch on GitHub, and writes what it removed, and what it could not and how to remove it by hand, to `cleanup.json` (T0-145). A worktree holding uncommitted or untracked work is kept. All three are kept when the worktree or the local branch holds a commit that is in neither the reviewed nor the merged head, or git cannot say. The branch on GitHub alone is kept when it holds such a commit, or GitHub cannot say. A run that stops or waits keeps all three. After a spike (FD-001 item 11), `handoff.md` names the draft pull request and its branch instead of a merge commit, and the branch on GitHub is kept: it holds the spike's evidence for the founder's decision.
