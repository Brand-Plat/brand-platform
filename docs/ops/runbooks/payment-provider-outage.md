# Payment provider outage or degradation

- **Owner:** Payments & Fiscal owner (on-call engineer)
- **Environment:** Production and provider sandbox
- **Version:** 0.1.0
- **Last validated:** Never (Stage 0 baseline)
- **Validation state:** Unvalidated — illustrative
- **Exercise report:** None yet (file under [drill-reports/README.md](drill-reports/README.md))

**Trigger:** Provider errors, timeouts, webhook delays, wallet or bank outage

**Roles:** On-call engineer; support lead for customer messaging

**Drill frequency:** Quarterly exercise with the provider sandbox failure modes

## Preconditions
- Provider status page and our own payment success rate and UNKNOWN counts are visible on the dashboard.

## Steps
> Note: Procedures and commands below are **illustrative** until validated by a sandbox/drill exercise.

1. Confirm it is the provider, not us: compare error classes, check their status, run the provider lookup call on a known intent.
2. If a second provider is live (Stage B), switch routing for the affected method with the routing flag; otherwise show the payment method as temporarily unavailable.
3. Do not retry payments blindly. Intents in UNKNOWN stay held within PAYMENT_UNKNOWN_HOLD_MAX_MINUTES and the per-customer limit, then resolve through lookup.
4. Increase the polling interval for lookups to avoid hammering the provider.
5. Post a short customer message through content (banner) and notifications for affected pending orders.
6. When the provider recovers: run the reconciliation for the outage window; resolve every UNKNOWN; handle late successes (re-reserve or refund automatically per the saga); review refunds that failed.

## Verification
- UNKNOWN count returns to normal; no order is approved without a verified payment; ledger and provider settlement agree for the window.

## Rollback
- Rolling back routing is a flag flip.

## Record
Write the date (UTC), who, timings, what was different from this text, and the fixes. File the report under [`drill-reports/README.md`](drill-reports/README.md) without embedding logs inline in this runbook.
