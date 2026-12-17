# Failure matrix to test (S-003, S-006, T0-050)

The failure cases of the checkout, payment and reservation sagas in [CONSISTENCY_AND_SAGAS.md](CONSISTENCY_AND_SAGAS.md). Every case not marked [A] needs a passing test before the Stage 0 exit (T0-050); a case marked [A] is built in Stage A.

## Cases
Duplicate webhook; out-of-order webhook; webhook before intent commit visible; late success after expiry; Redis down mid-saga; worker killed after commit before enqueue; provider verify timeout; amount mismatch; replica lag at failover [A] (TA-028); double submit of checkout; two buyers for the last unit; payment confirmation racing the sweeper on one reservation (ADR-0048).

## Test titles
The test title for each case is in the owning module's TESTS.md, section "Failure matrix": [checkout](../modules/checkout/TESTS.md), [payments](../modules/payments/TESTS.md), [inventory](../modules/inventory/TESTS.md), [ledger](../modules/ledger/TESTS.md).
