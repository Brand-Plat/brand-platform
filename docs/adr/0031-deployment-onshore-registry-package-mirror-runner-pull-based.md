# ADR-0031: Deployment: onshore registry, package mirror, runner, pull-based deploys

Status: Proposed
Stage: A
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Offshore Git and Expo services may be unreachable; hotfixes must still ship.

## Decision
Onshore container registry, npm mirror, build runner and Git mirror; pull-based deploys; break-glass hotfix procedure; mobile releases cannot be hotfixed offline, so logic stays server-driven and a self-hosted update server is considered later.

## Consequences
More infrastructure to run.

## Revisit trigger
S-001..S-007 and hosting contract.
