# ADR-0021: Reference-study workflow outside the repository; oracle tests

Status: Accepted
Stage: 0
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Studying Medusa, Saleor, Payload and policy engines speeds correct behaviour, but the product must be our own code.

## Decision
Reference repos live outside the product repo. Agents read docs and code, write behaviour specs and tests in our own words, run the tests against the reference as an oracle, classify each test (universal rule, reference quirk, Ethiopia override), then build from specs. Enterprise-licensed and copyleft folders are not read.

## Consequences
Process overhead; reduces defects.

## Revisit trigger
—
