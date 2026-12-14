# Customer and order support playbook

- **Status:** Current
- **Stage:** `[0]` (for `[0]`/`[A]` support, orders, payments, and delivery flows)
- **Owner:** Support lead
- **Authority class:** `canonical`
- **Effective date:** 2026-12-04
- **Last reviewed:** 2026-12-04
- **Next review:** 2027-03-04
- **Supersession:** None (initial canonical support playbook)

This playbook governs in-house customer and order support operations in Addis Ababa (`ET-AA`, `ETB`, **prepaid only** — no cash on delivery). All customer data stays onshore in Ethiopia; staff see masked personal data by default and must never copy customer PII into external tools, chat, or incident tickets.

## Contents

- [Channels, SLA, and onshore data rules](#channels-sla-and-onshore-data-rules)
- [Case intake and lookup](#case-intake-and-lookup)
- [Audited view-as and PII reveal](#audited-view-as-and-pii-reveal)
- [Standard handling flows](#standard-handling-flows)
- [Escalation to engineering and finance](#escalation-to-engineering-and-finance)

## Channels, SLA, and onshore data rules

1. **Supported channels:** Phone, SMS, and in-app contact. Customer messages from WhatsApp or Telegram are logged as staff-entered notes onshore unless an onshore-compatible integration is approved (`docs/modules/support/SPEC.md`).
2. **SLA clock:** `SUPPORT_FIRST_RESPONSE_HOURS` is measured in `Africa/Addis_Ababa` working hours, excluding Ethiopian public holidays (`SUP-007`).
3. **No foreign helpdesk:** Never export customer records, phone numbers, or addresses to offshore SaaS tools (`SECURITY_COMPLIANCE.md`).

## Case intake and lookup

- **Automatic case creation (`SUP-002`):** Cases open automatically for `refund.manual_required`, `payment.unknown` (beyond hold), and repeated `delivery.failed` events.
- **Manual lookup (`SUP-003`):** Search by order number or phone hash. Results display masked personal data until `support.pii.reveal` is exercised with a recorded reason.
- **Append-only notes (`SUP-006`):** Case notes are immutable; corrections append a new note linked to the original.

## Audited view-as and PII reveal

- **View-as (`SUP-004`):** Requires `support.view_as`, a mandatory reason, and is strictly read-only up to `SUPPORT_VIEW_AS_MAX_MINUTES`. Every session is written to the audit log.
- **PII reveal:** Requires `support.pii.reveal` and a specific case reason. Never screenshot or paste revealed PII into chat or postmortems.
- **Privacy holds (`SUP-008`):** If a customer record has an active legal hold or privacy request, erasure macros remain disabled.

## Standard handling flows

1. **Payment `UNKNOWN` or late success:** Check intent status in back-office (`payments`). Do not manually mark an order paid. If `payment.unknown` persists past `PAYMENT_UNKNOWN_HOLD_MAX_MINUTES` or multiple orders fail, escalate to Payments & Fiscal on-call per [`runbooks/payment-provider-outage.md`](../runbooks/payment-provider-outage.md).
2. **Refund requests:** Use the versioned `request refund` macro (`SUP-005`). Macros create an approval request for a second staff member (maker-checker); support agents never execute refunds directly.
3. **Delivery failure or address issue:** Verify delivery status and attempts in `delivery`. Coordinate re-attempt with the courier or open a return/refund approval if undeliverable.
4. **Return inspection & dispute:** Link the case to the `returns` inspection record. Disputed quality or short-pick claims follow warehouse supervisor review (`WAREHOUSE_SOPS.md`).

## Escalation to engineering and finance

- **Single-order bug or stuck state:** Escalate to `server-http` / `server-worker` on-call via [`service-ownership.md`](../service-ownership.md) with pseudonymous order ID and `traceId` only.
- **Systemic outage (> 1 affected order/payment):** Trigger incident triage per [`incidents/README.md`](../incidents/README.md) (`SEV-1` or `SEV-2`) and notify Support lead for customer banner/SMS coordination.
- **Suspected data exposure or account takeover:** Immediately escalate to Security lead and follow [`runbooks/breach-72-hours.md`](../runbooks/breach-72-hours.md).
