# Process and engineering workflow documentation

This index is **navigation-only** and does not define workflow policy, status, or lifecycle rules. Authority and classification rules live in [`authority.md`](authority.md).

## Active process artifacts

| Artifact | Classification | Purpose |
|---|---|---|
| [AGENT_OPERATING_MANUAL.md](AGENT_OPERATING_MANUAL.md) | Current — canonical | Agent execution rules specializing `AGENTS.md` |
| [context-routing-manifest.yaml](context-routing-manifest.yaml) | Current — canonical | Machine-readable context-routing manifest mapping task and module types to minimal required docs and conditional additions |
| [ENGINEERING_WORKFLOW.md](ENGINEERING_WORKFLOW.md) | Current — canonical | Branching, commit trailers (`Task:`, `Req:`), PR review, and git hooks |
| [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md) | Current — canonical | Register of unresolved human-owned decisions (`Q-001..Q-016`) |
| [PLANNING_METHOD.md](PLANNING_METHOD.md) | Current — canonical | Platform backlog and stage-gate planning method |
| [current-status.md](current-status.md) | Current — canonical | Current project status, canonical backlogs, and next executable task |
| [authority.md](authority.md) | Current — canonical | Machine-readable authority, precedence, and document-class registry |
| [rule-register.yaml](rule-register.yaml) | Current — canonical | Every engineering rule agents must follow, its source book or document, and the gate or review checklist that enforces it |
| [rule-register.md](rule-register.md) | Generated | Generated projection of `rule-register.yaml` (`python3 -I tools/check_rules.py --write`) |

## Verification and historical records

| Artifact | Classification | Purpose |
|---|---|---|
