# <BRAND> platform

First-party fashion and lifestyle e-commerce for Addis Ababa, Ethiopia. ETB only, English-only interface, prepaid orders, admin-curated creator looks, own stock.

**Status:** Stage 0 (walking skeleton). The application code so far is the server's boot configuration (`apps/server/src/config`), the error codes and problem builder (`packages/errors`) and the Next.js storefront (`apps/storefront`, with `packages/api-client` and `packages/contracts`), which T0-017 imports and T0-001 audits; the rest of the server, the other shared packages, database, worker and mobile skeleton are planned. See [`docs/process/current-status.md`](docs/process/current-status.md) for the verified boundary and next executable task.

## Where to start
- Full two-level documentation index: [docs/README.md](docs/README.md) (covers current, generated, planned, project-record, and historical boundaries).
- Humans and agents: [AGENTS.md](AGENTS.md) (and [CLAUDE.md](CLAUDE.md) for delegation), then [docs/STAGES.md](docs/STAGES.md) for the current stage (`CURRENT_STAGE: 0`).
- Current state and next task: [docs/process/current-status.md](docs/process/current-status.md).
- Backlog: [docs/product/tasks/](docs/product/tasks/), one file per task (generated index: [docs/product/TASKS.md](docs/product/TASKS.md); next task: `python3 -I tools/tasks/next.py`).
- Architecture and country rules: [docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md), [docs/ethiopia/README.md](docs/ethiopia/README.md), and [docs/adr/README.md](docs/adr/README.md).

## Prerequisites
pnpm 12. The root `package.json` pins Node.js and pnpm in its `devEngines` field (ADR-0045): pnpm switches to the pinned pnpm and downloads the pinned Node.js for this repository, so no other version manager is needed. Python 3 for the repository tools (version in `.python-version`). Later tasks add Docker with Compose and a local PostgreSQL and Redis via `infra/compose`.

## Quick start (`pnpm install`, `pnpm typecheck`, `pnpm lint` and `pnpm test` work today; the rest arrives with T0-014 and T0-023)
```
pnpm install
cp .env.example .env     # fill placeholders; never commit .env
docker compose -f infra/compose/dev.yml up -d
pnpm db:migrate && pnpm db:codegen
pnpm dev
```

## Documentation and conformance checks
The tools need Python 3.12 (pinned in `.python-version`, the version CI uses) and PyYAML. One-time setup with [uv](https://docs.astral.sh/uv/), which downloads Python 3.12 if it is missing:
```bash
uv venv                                  # creates .venv from .python-version
uv pip install -r tools/requirements.txt
source .venv/bin/activate                # Windows PowerShell: .venv\Scripts\Activate.ps1
python3 -I tools/check_docs.py           # Windows: the environment names it python, so: python -I tools/check_docs.py
node --test tests/money/money.test.mjs
```
`-I` ignores your user site-packages, so a PyYAML installed with `pip install --user` is not found; the virtual environment's is.
The optional PostgreSQL integrity suite requires `psql` and a disposable local database; see [tests/README.md](tests/README.md). For documentation and contract utilities, see [tools/README.md](tools/README.md).

## Rules in one paragraph
Money is integer santim, time is UTC, personal data stays in Ethiopia, there is no cash on delivery, and nothing for a later stage is built early. Every change links to a requirement and a task, starts with tests, and passes `docs/testing/DEFINITION_OF_DONE.md`.

## Placeholders
`<BRAND>`, `<DOMAIN>`, app identifiers and the legal entity name are placeholders. See `docs/PLACEHOLDERS.md`. A CI check blocks release builds that still contain them.
