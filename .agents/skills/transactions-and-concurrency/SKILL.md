---
name: transactions-and-concurrency
description: Use when writing or reviewing code that reads then writes the database, reserves or releases stock, posts to the ledger, changes order, payment or refund state, assigns numbers, edits an aggregate staff or customers share, uses SELECT FOR UPDATE, SKIP LOCKED, a version column, a lock, a sweeper or a batch job; or when two requests, workers or instances could race on the same rows.
---

# Transactions and concurrency

Two buyers will tap "pay" for the last pair of shoes in the same second. The database stops an oversell only if the code asks it to. Most race bugs follow one pattern: read a value, decide in TypeScript, then write, while another request does the same thing. Source: Kleppmann chapters 7, 8 and 9.

## Name the race first

| Race | What goes wrong | Typical place here |
|---|---|---|
| Lost update | Two read-modify-write cycles; the second overwrites the first | Stock counts, cart quantities, a staff edit to a product |
| Write skew | Two transactions each check a condition, then both write, and together they break it | "One open payment intent per order", "only one refund for this line", the last unit |
| Read skew | A report or check reads rows at two moments and sees a state that never existed | Reconciliation and invariant jobs reading several tables |
| Phantom | A check counts rows that match, a concurrent insert changes the answer | Gap-free numbering, "no other active reservation" |

PostgreSQL's default is read committed, which prevents dirty reads and dirty writes and nothing else above.

## Pick the protection, in this order

1. **A constraint.** Use a unique index, a `CHECK`, an exclusion constraint or the balanced-entry trigger. The database refuses the bad state, however the code races. (R-DATA-001)
2. **A conditional write in one statement.** For example reserving stock moves the quantity between buckets in one statement, `UPDATE inventory.stock_levels SET available = available - $q, reserved = reserved + $q WHERE` the offer's row at the selling location `AND available >= $q`, then checks the row count (CONSISTENCY_AND_SAGAS.md §1). Raising `reserved` without lowering `available` would let two buyers take the last unit. In SQL the offer is the `stock_levels.size_id` column and the key includes `stock_levels.location_id` (ADR-0028). There is no window between deciding and writing. (R-DATA-001)
3. **Lock what you read.** `SELECT ... FOR UPDATE` on the rows the decision depends on, always in the documented lock order. A worker draining a queue table uses `FOR UPDATE SKIP LOCKED` in batches. (R-DATA-002)
4. **Compare-and-set on `version`.** Use it for an aggregate edited from data read in an earlier request: `UPDATE ... SET ..., version = version + 1 WHERE id = $id AND version = $read`. Zero rows means a conflict for the caller, never a silent retry with stale data. (R-DATA-004)
5. **Serializable, rarely.** Use it only when the invariant spans rows no lock or constraint can cover. Say so at the call site and retry the whole transaction on a serialization failure. (R-DATA-003)

## Keep transactions short and closed

- One transaction does one business step. It makes no network calls: the provider is called after commit, and events and jobs go to the outbox inside the transaction (`idempotent-effects`). (R-DATA-002)
- Set `lock_timeout` and `statement_timeout` from `DB_LOCK_TIMEOUT_MS` and `DB_STATEMENT_TIMEOUT_MS` (CONFIG_CATALOGUE.md), with `SET LOCAL` inside the transaction. A lock wait that hits the timeout becomes `STOCK_LOCK_TIMEOUT` or the module's catalogue code, not a hang.
- Retry the whole transaction, from its first read, or nothing. Never retry the last statement on its own.
- The caller owns the transaction and passes `TransactionContext` to each facade. A module never opens its own transaction inside someone else's (ADR-0035, and ADR-0048 for payment confirmation and the sweeper, with their shared lock order).
- A lock in Redis or in memory is a speed-up, not a guarantee. A paused worker can wake up still believing it holds the lock. Back every such lock with a constraint, conditional write or version check. (R-DATA-005)

## Prove it

Write the race as a test: two real connections, a barrier, both act, assert the invariant. A unit test with one connection cannot show a race. Use `integration-testing`. A property test covers the arithmetic of money and stock; only a concurrent test covers the race.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | All of the above on one primary: checkout's lock order, conditional stock updates, the reservation sweeper with `SKIP LOCKED`, idempotent ledger posting, version checks on staff-edited rows. The failure matrix in CONSISTENCY_AND_SAGAS.md §10 includes "two buyers for the last unit" and "double submit of checkout"; each needs a concurrent test. |
| [A] | Campaign traffic makes hot offers real. Keep checkout touching only the documented rows, and keep lock waits bounded. The 3× load test must show no oversell and no lock pile-up. Warehouse scans and returns add concurrent writers to stock: same rules. |
| [B] | Gift cards, store credit and creator payouts are new balances. Each balance check and debit is one conditional write or a locked row, never read-then-write. Quorum or HA failover can abort in-flight transactions, so every transaction must be safe to retry whole. |
| [C] | Reviews, votes, follows and fit feedback are counters many users update at once. Use increments in SQL or derived counts (`derived-data`), never read-modify-write in code. |
| [D] | If a module is extracted, its transaction can no longer span the old database. Each step that used to be one transaction becomes a saga with idempotent steps. Design facades now so that each call is a whole business step. |
| [E] | Partitioned and archived tables keep their constraints per partition. A uniqueness rule that must span partitions needs its own table. Multi-site stays single-writer (active-passive). |

## Project binding

- Checkout transaction, lock order, sagas, sweeper and retry policy: [CONSISTENCY_AND_SAGAS.md](../../../docs/architecture/CONSISTENCY_AND_SAGAS.md). The caller-owned transaction is ADR-0035.
- Constraints over code, `version` columns, append-only tables and status `CHECK` constraints: [DATA_CONVENTIONS.md](../../../docs/architecture/DATA_CONVENTIONS.md). Transitions are checked in the domain ([STATE_MACHINES.md](../../../docs/architecture/STATE_MACHINES.md)); the database only checks that the status is an allowed value. So the write that changes status is conditional, `WHERE status = $from`, with the row count checked, which is what stops two concurrent `approve` calls.
- Ledger balance and idempotent posting: [PAYMENTS_AND_LEDGER.md](../../../docs/architecture/PAYMENTS_AND_LEDGER.md). Gap-free fiscal numbering is assigned inside the issuing transaction ([DATA_CONVENTIONS.md](../../../docs/architecture/DATA_CONVENTIONS.md), "Identifiers").
- Payment, ledger, stored value, checkout and orders are founder-owned paths; ask a human before changing them (AGENTS.md and `.github/CODEOWNERS`).
- Errors for lock timeouts and conflicts come from the catalogue: `error-design`.
