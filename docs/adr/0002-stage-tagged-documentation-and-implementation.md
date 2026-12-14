# ADR-0002: Stage-tagged documentation and implementation

Status: Accepted
Stage: ALL
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Agents need to see future work to keep interfaces compatible, but must not build it early. Writing only one stage at a time risks designing Stage A so it blocks Stage B.

## Decision
All stages live in one document set. Every requirement, rule, task, table and screen carries a stage tag. Depth tapers: 0 and A implementation-ready, B design-level, C to E intent and seams. AGENTS.md states the current stage and the rule to implement only current-or-earlier items. CI checks tags.

## Consequences
Later-stage text can go stale; sections are refreshed at each stage gate.

## Revisit trigger
Each stage gate.
