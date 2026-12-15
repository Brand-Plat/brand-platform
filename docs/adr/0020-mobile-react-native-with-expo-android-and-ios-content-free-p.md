# ADR-0020: Mobile: React Native with Expo, Android and iOS; content-free push

Status: Accepted
Stage: B
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Shared TypeScript stack; Android is the large majority of the market; Apple has no Ethiopian storefront, so iOS distribution is constrained.

## Decision
One Expo codebase for both platforms. Push notifications carry no content; the app fetches details on open. Minimum-version policy, remote config and forced update screens. Release process accounts for store review times.

## Consequences
iOS install friction in Ethiopia remains.

## Revisit trigger
Apple distribution confirmed.
