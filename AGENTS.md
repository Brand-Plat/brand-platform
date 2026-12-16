# AGENTS.md

`<BRAND>` (placeholder: docs/PLACEHOLDERS.md) is a first-party fashion and lifestyle shop for Addis Ababa, Ethiopia. Why it exists, who the customer is and what we will not do: [docs/product/COMPANY.md](docs/product/COMPANY.md). This repository holds documents, tools and conformance tests; Stage 0 tasks create the code.

## Product facts (never contradict them)
- One market (`ET-AA`) and one currency (ETB, integer santim). Keep `market_id` and `currency` columns. Never build multi-market or multi-currency features.
- English-only interface. Text inputs accept Ethiopic script. No translations.
- Prepaid only. There is no cash on delivery in any code, copy, error, test or mock.
- We sell our own stock, bought by hand. No marketplace, sellers, seller payouts, supplier APIs or portals.
- Creator looks are curated by admins. Creators never upload or tag.
- Personal data stays in Ethiopia. Never send it to a foreign service. Never put it in logs, events, errors, fixtures, URLs or labels. Staging and CI use synthetic data only. Never touch production or its secrets.

## Stage
The current stage is 0 (walking skeleton; docs/STAGES.md). Build only items tagged `[0]`. Read later stages only to keep interfaces compatible; never create code, tables, flags or UI for a later stage. Never remove or bypass a seam. Only a human changes the stage.

## How to work
- Pick documents with [docs/process/context-routing-manifest.yaml](docs/process/context-routing-manifest.yaml) (read order and per-task bundles). Before module work, read the module's AGENTS.md, SPEC.md and TESTS.md.
- A task goes through the stages in [factory/factory.yaml](factory/factory.yaml) (factory/DECISIONS.md); your role's instructions are in `factory/workers/` and your step's in `factory/stages/`.
- Every change names a task from [docs/product/tasks.yaml](docs/product/tasks.yaml), the only backlog; `python3 -I tools/tasks/next.py` names the next one. Module code also names its requirement IDs.
- Write the acceptance tests from the module's SPEC.md first. Then make the smallest change that passes them. No speculative abstractions.
- If the spec is unclear or missing, add a row to docs/process/OPEN_QUESTIONS.md and stop. Never guess. Never invent an API, package, endpoint, legal rule or vendor behaviour. Cite the document you relied on. In a session with a human, keep doing the reversible work the question does not affect while you wait for the answer.
- Never change the meaning of a shipped error code, event name or API field; add a new one. A breaking change needs an ADR.
- Never edit an applied migration. Locking or breaking schema changes follow expand/contract (docs/architecture/MIGRATIONS.md).
- Until `pnpm test:arch` exists (T0-011): domain code imports no framework, database or other module internals; modules talk only through their `index.ts` facade or events; money is never floating point; VAT is computed only in `packages/domain-et`.
- Before adding a runtime dependency, confirm the package exists and check its licence and maintainer health (docs/security/SUPPLY_CHAIN.md).
- Reference projects stay outside the repository. Never copy, vendor or import them, and never read code under a commercial or copyleft licence.

## Ask a human before you continue when
- the change touches payment, ledger, tax, stored value, permissions, authentication, privacy, fiscal records or migrations;
- a spec conflicts with a law or a vendor document;
- a one-way door (docs/PLACEHOLDERS.md) is affected;
- a new dependency has a single maintainer;
- a fact you need is marked `[TO CONFIRM`.

## When documents disagree
[docs/process/authority.md](docs/process/authority.md) decides. Fix the owning document first, then its consumers, in the same change.

## Checks
Run the gates in docs/testing/quality-gates.yaml that apply to your change; at least `python3 -I tools/check_docs.py`. Fix a failing hook; never skip it.
