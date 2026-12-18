# Orders — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| unit | Status derivation table |
| property | Illegal transitions rejected; events complete |
| integration | Approval and allocation atomicity |
| replay | Duplicate payment events |
| time | SLA clocks with holidays and EAT |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `ORD-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| ORD-001 | unit | `ORD-001: order status derives from line statuses SHIPPED and DELIVERED` |
| ORD-002 | property | `ORD-002: human order number check character validates and rejects mistypes` |
| ORD-003 | unit | `ORD-003: illegal order transition returns ORDER_INVALID_TRANSITION without event` |
| ORD-004 | integration | `ORD-004: payment.succeeded approves order and allocates lines in one transaction` |
| ORD-004 | integration | `ORD-004: payment.failed cancels the order` |
| ORD-004 | integration | `ORD-004: payment.expired leaves the order PENDING_PAYMENT until its reservations expire` |
| ORD-005 | integration | `ORD-005: cancel after PICKED returns ORDER_CANNOT_CANCEL and offers intercept` |
| ORD-006 | integration | `ORD-006: order approval creates fulfilment order and warehouse pick tasks` |
| ORD-007 | integration | `ORD-007: unfulfillable line triggers SLA refund within configured days` |
| ORD-008 | contract | `ORD-008: customer and staff timelines list all order state transitions` |
| ORD-009 | integration | `ORD-009: staff address change after PICKED is rejected` |
| ORD-010 | integration | `ORD-010: line.shipped queues one notification SMS job` |

## Invariants (property or database level)
- Order events are append-only
- Orders reference pseudonymous customer ids only
- Price snapshot never changes after placement
