# Documentation authority

This file decides which document wins when two documents disagree. It replaces the earlier source-of-truth matrix and document register. `tools/check_docs.py` reads the two tables below. Every tracked document must match a row in the path table.

## Rules

1. **One owner per fact.** Each kind of fact has exactly one owning document (the fact table). Other documents may link to it, quote it with the source named, or be generated from it. They may not redefine it.
2. **Precedence.** If two documents disagree, the higher one in the list wins:
   1. AGENTS.md
   2. an accepted ADR
   3. the owning document in the fact table
   4. a module's AGENTS.md
   5. everything else
3. **A gap is not a win.** A planned document that does not exist yet does not win. The conflict goes to the task that creates it. A path marked *planned* may be cited before it exists; the checker allows that only on a line that says "planned".
4. **Classes stay fixed.** Navigation, generated, historical and template files never become requirements, even when they are quoted or linked.
5. **Fix both sides.** When you find a conflict, fix the owning document first, then its consumers, in the same change. Record anything you cannot fix as an open question.

## Fact table

| Fact | Owning document | Owner |
|---|---|---|
| Repository-wide agent rules | `AGENTS.md` | Founder |
| Company purpose, north star and goals | `docs/product/COMPANY.md` | Founder |
| Stages and the current stage | `docs/STAGES.md` | Founder |
| Architecture decisions | the accepted ADR in `docs/adr/` (a proposed ADR records intent only) | Founder accepts |
| Business rules (BR ids) | `docs/product/BUSINESS_RULES.md` | Founder |
| Backlog and task status | `docs/product/tasks.yaml` (`docs/product/TASKS.md` and `docs/process/current-status.md` are generated from it) | Founder |
| Current status | generated from the backlog and `docs/STAGES.md` | Generated |
| Module boundaries and names | `docs/architecture/ARCHITECTURE.md` | Founder |
| Module requirements and acceptance | `docs/modules/<module>/SPEC.md` | Module owner |
| Module test plans | `docs/modules/<module>/TESTS.md` | Module owner |
| Module agent guidance | `docs/modules/<module>/AGENTS.md` | Module owner |
| Configuration keys and feature flags | `docs/product/CONFIG_CATALOGUE.md` | Per key |
| Error codes | `docs/api/error-catalogue.yaml` (shape: `docs/api/API_GUIDELINES.md`) | API owner |
| API style and contracts | `docs/api/API_GUIDELINES.md`, `docs/api/contracts/*.md` (later the contracts package) | API owner |
| Permissions and roles | `docs/architecture/ROLE_PERMISSION_MATRIX.md` + `docs/architecture/sql/seed_roles_permissions.sql` | Founder |
| Events | `docs/architecture/EVENTS.md` (catalogue), `docs/architecture/EVENT_SCHEMAS.md` (payloads) | Producing module |
| Physical schema | `docs/architecture/DATA_SCHEMA*.md` + `docs/architecture/sql/*.sql` (later the applied migrations) | Founder |
| State machines | `docs/architecture/STATE_MACHINES.md` | Owning module |
| Money and rounding | `docs/ethiopia/MONEY_AND_ROUNDING.md` | Founder, accountant |
| Compliance obligations | `docs/ethiopia/COMPLIANCE_REGISTER.md` (detail in `docs/ethiopia/*.md`) | Founder, counsel |
| Security baseline | `docs/security/SECURITY_COMPLIANCE.md` | Founder |
| Privacy and retention | `docs/security/PRIVACY_AND_RETENTION.md` | Founder |
| Identity and sessions | `docs/architecture/IDENTITY_AND_SESSIONS.md` | Founder |
| Quality gates | `docs/testing/quality-gates.yaml` | Founder |
| Software factory: pipeline, roles, stage prompts and scorers | `factory/` (factory/DECISIONS.md) | Founder |
| Screen inventories | `docs/ux/*_SCREENS.md` | Founder |
| Operational procedures | `docs/ops/WAREHOUSE_SOPS.md`, `docs/ops/COST_AND_CAPACITY.md`, one file per runbook in `docs/ops/runbooks/` | Founder |
| Placeholders such as `<BRAND>` | `docs/PLACEHOLDERS.md` | Founder |
| Open questions | `docs/process/OPEN_QUESTIONS.md` | Founder |
| Document authority | this file | Founder |

## Path table

Patterns are matched against repository-relative paths, top to bottom; the first match wins. `*` matches within one folder; `**` matches across folders.

| Pattern | Class |
|---|---|
| `AGENTS.md` | canonical |
| `CLAUDE.md` | navigation |
| `README.md` | navigation |
| `REVIEW.md` | navigation |
| `**/README.md` | navigation |
| `docs/process/authority.md` | canonical |
| `docs/process/current-status.md` | generated |
| `docs/product/TASKS.md` | generated |
| `docs/product/TRACEABILITY.md` | generated |
| `docs/testing/QUALITY_GATES.md` | generated |
| `docs/testing/VERIFICATION_LOG.md` | historical |
| `docs/ops/incidents/postmortem-template.md` | template |
| `docs/ops/runbooks/drill-reports/*.md` | historical |
| `docs/ops/incidents/*.md` | historical |
| `docs/modules/MODULE_SPEC_TEMPLATE.md` | template |
| `docs/process/templates/*` | template |
| `.github/pull_request_template.md` | template |
| `docs/guides/*.md` | canonical |
| `docs/**/*.md` | canonical |
| `docs/**/*.yaml` | canonical |
| `docs/**/*.sql` | canonical |
| `tests/**` | canonical |
| `tools/**` | canonical |
| `factory/**` | canonical |
| `.claude/agents/*.md` | navigation |
| `pnpm-lock.yaml` | generated |
| `pnpm-workspace.yaml` | canonical |

Classes:
- **canonical:** current facts, governed by the rules above.
- **navigation:** links and orientation only.
- **generated:** produced by a tool. Never edit it by hand.
- **historical:** evidence of what happened. Append-only: add new entries at the end, and never change or delete an existing one (G-063).
- **template:** a pattern to copy.
