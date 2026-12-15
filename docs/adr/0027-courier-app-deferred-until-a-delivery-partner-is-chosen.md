# ADR-0027: Courier app deferred until a delivery partner is chosen

Status: Accepted
Stage: A
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
The partner may have its own rider app; building one early may be wasted.

## Decision
DeliveryAdapter plus manual-scan fallback and delivery-code confirmation. A small courier web app is built only if the chosen partner has no tooling, or if own riders are funded.

## Consequences
Dependence on partner event quality.

## Revisit trigger
Delivery partner decision.
