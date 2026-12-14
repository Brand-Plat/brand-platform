# Stored value (gift cards and store credit) — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is B; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: stored_value.stored_value_accounts, stored_value_entries, gift_cards; [E] loyalty_programs, loyalty_entries, corporate_card_orders
- Publishes events: storedvalue.issued, storedvalue.redeemed, storedvalue.expired, loyalty.accrued, loyalty.expired
- Consumes events: payment.succeeded, refund.succeeded, return.inspected
- May call (facades only): payments (purchase and refund), ledger (via events), notifications, risk
- Business rules: BR-SV-001..005, BR-PRC-007
- Errors used: STORED_VALUE_INSUFFICIENT, STORED_VALUE_CODE_INVALID, STORED_VALUE_LOCKED, APPROVAL_REQUIRED, RESOURCE_NOT_FOUND, STATE_INVALID_TRANSITION, VALIDATION_INVALID_PHONE_ET
- Permissions: storedvalue.view, storedvalue.adjust, storedvalue.void
- Config keys: GIFT_CARD_DENOMINATIONS_MINOR, GIFT_CARD_MIN_MINOR, GIFT_CARD_VALIDITY_MONTHS, GIFT_CARD_DAILY_PURCHASE_LIMIT_MINOR, GIFT_CARD_ALLOW_CASH_OUT, STORED_VALUE_VAT_TIMING, GIFT_CARD_CODE_MAX_FAILURES

## Invariants
- Balance equals the sum of entries; entries are append-only
- Balance never negative
- A code is stored only as a hash and is shown once

## Layout
`apps/server/src/modules/stored-value/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA_STAGE_B_TO_E.md (Stage B tables), ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage B DDL in DATA_SCHEMA_STAGE_B_TO_E.md (the SQL tests in tests/sql must still pass).
