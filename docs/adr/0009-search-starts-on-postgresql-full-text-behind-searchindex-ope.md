# ADR-0009: Search starts on PostgreSQL full-text behind SearchIndex; OpenSearch on triggers

Status: Accepted
Stage: A
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Fewer stateful systems for one operator; a small catalogue does not need a search cluster yet.

## Decision
Implement SearchIndex over PostgreSQL full-text, trigram matching, our own normalisation and synonym tables. Move to OpenSearch when the catalogue exceeds ~10,000 products, p95 search exceeds 300 ms, facet queries are heavy, or relevance needs typo and semantic features.

## Consequences
A migration path is designed in, not built.

## Revisit trigger
Triggers in the decision.
