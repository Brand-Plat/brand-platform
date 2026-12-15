# ADR-0011: Money: integer santim, bigint in the ledger, central rounding rules

Status: Accepted
Stage: 0
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Rounding differences cause reconciliation failures with wallets and tax documents.

## Decision
Integer minor units; `amountMinor` in APIs and columns ending in `_minor` (ADR-0030); no floats or decimals; all arithmetic in packages/domain-et; VAT-inclusive prices decomposed at invoicing; line-level rounding rule to be confirmed with the accountant and fixed in MONEY_AND_ROUNDING.md.

## Consequences
Rounding policy is a one-way door once invoices are issued.

## Revisit trigger
Accountant confirmation before first real invoice.
