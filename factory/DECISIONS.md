# Software factory decisions

The decisions that govern the software factory in `factory/`: how work moves from a task to a merged commit, who may merge, and where the founder's credential lives. They are about how this repository is built, not about the platform, so they are kept here rather than in `docs/adr/`, which holds platform decisions only (founder decision, 2026-12-16).

Each decision is one file in [decisions/](decisions/), named by its id, such as [decisions/FD-001.md](decisions/FD-001.md). Two pull requests that each add a decision then never change the same file (FD-010). A new decision takes the next free id; if two pull requests pick the same one, git reports a conflict on that one file and the later pull request takes the next id. A citation of `factory/DECISIONS.md item N` that names no decision means item N of FD-001.

The founder owns this file and `decisions/` (`.github/CODEOWNERS`). A change to a decision is a pull request that edits its file and records the founder's approval in `docs/testing/VERIFICATION_LOG.md`.
