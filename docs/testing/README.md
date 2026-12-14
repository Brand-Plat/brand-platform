# Testing and verification documentation

This index is **navigation-only** and does not define test policy, quality gates, or verification evidence. Authority and classification rules live in [`docs/process/authority.md`](../process/authority.md).

## Active testing artifacts

| Artifact | Classification | Purpose |
|---|---|---|
| [TESTING_GUIDE.md](TESTING_GUIDE.md) | Current — canonical | Test lanes, fixtures, conformance suites, and verification procedure |
| [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md) | Current — canonical | Per-task and per-pull-request completion checklist |
| [TEST_INFRASTRUCTURE.md](TEST_INFRASTRUCTURE.md) | Current — canonical | Test infrastructure, runners, and command catalogue |
| [quality-gates.yaml](quality-gates.yaml) | Current — canonical | Machine-readable register of every automated quality gate and its status |
| [QUALITY_GATES.md](QUALITY_GATES.md) | Generated | Generated catalogue of the quality gates (`python3 -I tools/check_gates.py --write`) |
| [test-quality-rules.md](test-quality-rules.md) | Current — canonical | Gate G-058: mechanical test-quality checks, the ratchet baseline and how to suppress a judgment rule |

## Verification records

| Artifact | Classification | Purpose |
|---|---|---|
| [VERIFICATION_LOG.md](VERIFICATION_LOG.md) | Current/Historical — verification record | Immutable container of historical (2026-11-30/12-01) and candidate-bound verification records |
