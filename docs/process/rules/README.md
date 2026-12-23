# Engineering rule register

Every rule agents must follow, where it comes from, and what enforces it: one file per rule, named by its id (`R-TEST-001.yaml`), so two pull requests that each add a rule never change the same file (factory/decisions/FD-010.md). `python3 -I tools/check_rules.py` checks every file and the skills; `python3 -I tools/build_views.py` renders the table in `docs/process/rule-register.md`, which is built, not committed.

A rule with no enforcement is not a rule. Add a new book's rules here, never only in a skill. A new rule takes the next free id in its area; if two pull requests pick the same one, git reports a conflict on that file and the later pull request takes the next id.

| Field | Meaning |
|---|---|
| `id` | R-<AREA>-NNN, never reused, and the file's name |
| `rule` | the rule as one imperative sentence |
| `source` | where it comes from: a book chapter ("Khorikov ch. 5") or a project document path |
| `enforcement` | `{kind: gate, gate: G-NNN}`, with `check: TQ-NNN` when the gate has named checks: a catalogue gate decides. `{kind: review, checklist: ...}`: no tool can decide, so the independent review agent answers the checklist question |
| `stage` | the stage tag the rule applies from: 0, A, B, C, D or E. A rule applies to a task whose stage is this stage or later; a reviewer answers its checklist only then. Before that it only keeps interfaces compatible. Each skill's `## By stage` table has a row for the stage of every rule it teaches (tools/check_rules.py) |
| `skills` | the agent skills that teach the rule (directories under `.claude/skills`) |

## Where the rules come from

- Unit testing (Khorikov, Unit Testing Principles, Practices, and Patterns)
- Software design (Ousterhout, A Philosophy of Software Design, 1st edition) The book's case for investing in design (ch. 3 and 16) is read inside AGENTS.md: invest in the quality of the interface the task needs, never in abstraction for a later stage. Its case against test-first development (ch. 19) is not adopted; tests stay first.
- Data systems (Kleppmann, Designing Data-Intensive Applications, 1st edition)
- SQL (Karwin, SQL Antipatterns, 1st edition). Where the book and DATA_CONVENTIONS.md differ, the project wins: money is integer santim in bigint (not NUMERIC), statuses are text with CHECK, media lives in the object store, and module schemas never reference each other by foreign key.
- Security by design (Deogun, Johnsson and Sawano, Secure by Design, 1st edition). The controls themselves (classification, residency, OTP, maker-checker, scrubber, OpenBao) are owned by docs/security; these rules are the code-level design that makes those controls hold.
- Domain-driven design (Khononov, Learning Domain-Driven Design, 1st edition). Modules are the bounded contexts; their boundaries and schema ownership are one-way doors (docs/architecture/ARCHITECTURE.md).
- Stability and production readiness (Nygard, Release It!, 2nd edition). Service levels, degradation modes, drills and the delivery pipeline are owned by docs/architecture; these rules are the code that makes them hold.
- API design (Geewax, API Design Patterns, 1st edition). docs/api/API_GUIDELINES.md and the contract files win every conflict: UUIDv7 ids instead of the book's Base32, cursor and limit instead of page tokens, typed filter parameters instead of filter strings, noun sub-resources instead of most ":verb" methods, and no URL versioning.
- Threat modeling (Shostack, Threat Modeling: Designing for Security, 2014). docs/security/THREAT_MODEL.md is the model and is founder-owned; these rules say when and how a change must add to it.
- Observability (Majors, Fong-Jones and Miranda, Observability Engineering, 1st edition). The stack, metric names, log fields, alerts and service levels are owned by docs/architecture/OBSERVABILITY.md and RELIABILITY_AND_DR.md. The book's wide high-cardinality events map to structured log fields and span attributes here, because Prometheus and Loki labels must stay low-cardinality.
- Tidying and refactoring (Beck, Tidy First?, 1st edition; Fowler, Refactoring, 2nd edition). Ousterhout wins clashes: extract a function to name a concept or hide a decision, never only to make functions short. Squash merging (ENGINEERING_WORKFLOW.md) means a structure-only change needs its own pull request to stay separate.
- Evolutionary architecture (Ford, Parsons, Kua and Sadalage, Building Evolutionary Architectures, 2nd edition). docs/testing/gates/ is the catalogue of fitness functions; these rules say when a characteristic needs one and how it stays honest.
- Legacy code (Feathers, Working Effectively with Legacy Code, 1st edition). "Legacy" here means code without tests that pin the behaviour being changed: the imported storefront first, then any older code.
- Agent skill repositories (MIT): Lauren Tan's pstack (cursor/plugins at ddb8f8d), Matt Pocock's skills (at 0cf239c) and Addy Osmani's agent-skills (at 57d90c8), read on 2026-12-16. Ideas are adapted to this project in our own words; no text is copied. Where they disagree with our docs (tests first, expand and contract, founder gates), our docs win.
- Second set of agent skill repositories, read on 2026-12-16, ideas adapted in our own words: Cloudflare's security-audit-skill (MIT, at 0f8d276), Affaan Mustafa's ECC (MIT, at bf100d5), Jesse Vincent's superpowers (MIT, at 522986d), Julius Brussee's caveman (MIT, at c5fea1e), Anthropic's skills (Apache-2.0, at c82f95b) and Google's elephant-goldfish-model (Apache-2.0, at c78ce56); SnailSploit's claude-red (MIT, at 6196ba7) only as an attack-class checklist in vulnerability-review. Our docs win where they disagree.
