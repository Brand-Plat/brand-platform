# Payments — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| property | One confirmed attempt per intent; refund bounds; provider reference uniqueness |
| contract | Provider adapters against recorded sandbox responses |
| integration | Reconciliation fixtures |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `PAY-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| PAY-001 | unit | `PAY-001: provider with webhookSigned false routes verification through lookup only` |
| PAY-002 | integration | `PAY-002: database rejects second open payment intent for same order` |
| PAY-003 | replay | `PAY-003: duplicate provider webhook event is processed once asynchronously` |
| PAY-004 | security | `PAY-004: verified payment amount mismatch flags intent and blocks order approval` |
| PAY-005 | integration | `PAY-005: intent deadline is the reservation expiry minus the verify margin` |
| PAY-006 | integration | `PAY-006: late payment success with exhausted stock auto-refunds and cancels order` |
| PAY-007 | integration | `PAY-007: database constraint prevents refunds summing above captured amount` |
| PAY-008 | contract | `PAY-008: Chapa sandbox adapter passes verification and refund failure matrix` |
| PAY-010 | integration | `PAY-010: daily reconciliation opens owned exception for captured payment without order` |
| PAY-011 | integration | `PAY-011: short refund reserve queues refund and raises alert` |
| PAY-012 | failure | `PAY-012: unhealthy payment provider is hidden from checkout with notice` |

## Failure matrix
These titles cover this module's cases from [FAILURE_MATRIX.md](../../architecture/FAILURE_MATRIX.md).

| Case | Requirement | Type | Test title |
|---|---|---|---|
| Duplicate webhook | PAY-003 | integration | `PAY-003: two concurrent deliveries of one provider event store one event and confirm the payment once` |
| Out-of-order webhook | PAY-003 | replay | `PAY-003: webhook for an earlier state arriving after SUCCEEDED changes no payment, stock or order state` |
| Webhook before intent commit visible | PAY-003 | replay | `PAY-003: webhook processed before its intent is visible is kept and confirms the payment once the intent is visible` |
| Late success after expiry | PAY-006 | integration | `PAY-006: late payment success with stock available re-reserves and approves the order` |
| Late success after expiry | PAY-006 | integration | `PAY-006: EXPIRED intent paid with reservations still ACTIVE converts them and approves the order, with no re-reserve or refund` |
| Late success after expiry | PAY-006 | integration | `PAY-006: success after a FAILED intent cancelled the order is auto-refunded, never re-reserved` |
| Late success after expiry | PAY-006 | integration | `PAY-006: UNKNOWN intent of an expired order is still re-verified; success re-reserves or refunds, never approves on released stock` |
| Redis down mid-saga | PAY-003 | failure | `PAY-003: stored webhook still confirms the payment once when Redis stops mid-saga` |
| Worker killed after commit before enqueue | PAY-003 | failure | `PAY-003: worker killed after commit and before enqueue loses no provider event and confirms the payment once` |
| Provider verify timeout | PAY-005 | failure | `PAY-005: outage or inconclusive answer at the deadline moves a PROCESSING or REQUIRES_ACTION intent to UNKNOWN, schedules re-verification (1, 2, 5, 10, 30 min, hourly) and extends every reservation once to now + PAYMENT_UNKNOWN_HOLD_MAX_MINUTES, never shorter, in one transaction` |
| Provider verify timeout | PAY-005 | failure | `PAY-005: outage or inconclusive answer before the deadline is retried; the intent keeps its status` |
| Provider verify timeout | PAY-005 | failure | `PAY-005: timeout job after the reservations expired moves the intent to UNKNOWN, schedules re-verification and holds no stock` |
| Provider verify timeout | PAY-005 | integration | `PAY-005: paid answer at the deadline approves the order for a REQUIRES_ACTION intent` |
| Provider verify timeout | PAY-005 | integration | `PAY-005: unpaid answer at the deadline moves the intent to EXPIRED without extending the reservations` |
| Provider verify timeout | PAY-005 | integration | `PAY-005: timeout job and sweeper on two connections end with the intent UNKNOWN and the order's reservations all extended or all released` |
| Provider verify timeout | PAY-005 | integration | `PAY-005: no verify answer when some of the order's reservations expired gives UNKNOWN and extends none` |
| Provider verify timeout | PAY-005 | integration | `PAY-005: confirmation racing the timeout job on two connections ends SUCCEEDED, with stock allocated once and the order APPROVED, in either commit order` |
| Provider verify timeout | PAY-005 | integration | `PAY-005: payment confirmed while the timeout job waits for verify stays SUCCEEDED; the job changes nothing` |
| Provider verify timeout | PAY-005 | integration | `PAY-005: unanswered re-verification or a redelivered timeout job never extends the reservations again` |
| Amount mismatch | PAY-004 | security | `PAY-004: amount mismatch found by the timeout job flags intent and blocks order approval` |
| Replica lag at failover [A] | PAY-010 | failure | `PAY-010: captured payment whose order was lost to replica lag at failover gets an owned reconciliation exception` |

## Invariants (property or database level)
See [AGENTS.md](AGENTS.md#invariants).
