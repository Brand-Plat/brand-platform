# ADR-0022: Fiscal adapter with gap-free numbering, queue and credit notes

Status: Accepted
Stage: 0
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Directive 1142/2026 introduces registered electronic invoices; rollout details are unconfirmed.

## Decision
A FiscalAdapter interface (issue, register, cancel, credit_note, status) with a stub at Stage 0. Invoice registration is a step in order and refund sagas. Offline queue with retries; manual-invoice path with registration within 72 hours of restoration; immutable documents with content hash. Trigger and blocking policy configurable. See FISCAL_ADAPTER.md.

## Consequences
Provider or direct integration chosen later without touching orders.

## Revisit trigger
Ministry rules and provider choice.
