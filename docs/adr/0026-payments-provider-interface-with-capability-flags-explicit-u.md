# ADR-0026: Payments: provider interface with capability flags; explicit unknown state

Status: Accepted; property spelling is camelCase per ADR-0034
Stage: 0
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Providers differ: refund APIs, webhook signing, split settlement. Wallet confirmations can lag.

## Decision
PaymentProvider exposes capability flags (supportsRefund, webhookSigned, refundMode). Every payment is verified twice. States include unknown with a capped stock hold. Daily reconciliation. A second provider with signed webhooks and a refund path is required by Stage B.

## Consequences
More code per provider.

## Revisit trigger
Contracts and sandbox results.
