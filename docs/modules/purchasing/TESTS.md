# Purchasing — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| property | Cost allocation conserves totals for random cost sets; average cost recalculation matches a reference |
| unit | Foreign-currency conversion with micro-unit rates; transition table |
| integration | Parcel with two purchases and mixed bases against PostgreSQL |
| replay | landed_cost.finalised delivered twice posts one ledger set |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `PUR-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| PUR-001 | known-answer | `PUR-001: foreign-currency purchase line converts to santim with round_half_up` |
| PUR-002 | unit | `PUR-002: CLOSED purchase transition to ORDERED fails with STATE_INVALID_TRANSITION` |
| PUR-003 | security | `PUR-003: purchase screenshot attachment requires purchasing.manage permission` |
| PUR-004 | unit | `PUR-004: shared inbound parcel allocates costs across multiple purchases` |
| PUR-005 | property | `PUR-005: inbound cost allocation conserves exact total across lines` |
| PUR-006 | integration | `PUR-006: finalising landed cost sets batch unitCost and emits landed_cost.finalised` |
| PUR-007 | integration | `PUR-007: unplanned receipt enters IN_QC with placeholder and cannot be sold` |
| PUR-008 | integration | `PUR-008: opening short-shipment claim reduces expected receiving quantity` |
| PUR-009 | known-answer | `PUR-009: batch acceptance recalculates weighted average cost` |
| PUR-010 | integration | `PUR-010: pricing receives unit cost from purchasing facade and requires approval below cost` |

## Invariants (property or database level)
- Landed cost allocation conserves the total exactly (largest remainder)
- A finalised cost is never edited; corrections are new cost lines
- Foreign amounts are never shown to customers

## Stage C to E test plan

Written before implementation. Every test title starts with the requirement id so `pnpm check:trace` finds it.

| Requirement | Type | Test title |
|---|---|---|
| PUR-012 | unit | `PUR-012: history shorter than the minimum yields no forecast` |
| PUR-012 | integration | `PUR-012: job is idempotent per model version and date` |
| PUR-012 | unit | `PUR-012: stock-out days are excluded from the demand estimate` |
| PUR-013 | unit | `PUR-013: suggested quantity subtracts open purchases` |
| PUR-013 | integration | `PUR-013: listing suggestions writes no purchase` |
| PUR-013 | unit | `PUR-013: dismissal stores the reason` |
| PUR-014 | unit | `PUR-014: WAPE computation on a fixed fixture` |
| PUR-014 | integration | `PUR-014: worse candidate cannot be activated` |
| PUR-014 | integration | `PUR-014: backtest result is stored per run` |
