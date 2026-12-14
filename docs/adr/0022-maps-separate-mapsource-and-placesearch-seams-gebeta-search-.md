# ADR-0022: Maps: separate MapSource and PlaceSearch seams; Gebeta search first; Google client-side only

Status: Accepted (pilot S-004)
Stage: A
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: S-004

## Context
Address search quality in Addis matters; Google loads expose visitor IPs; Google billing from Ethiopia is unconfirmed.

## Decision
MapSource (display): Google in the browser or app with consent, and Gebeta tiles. PlaceSearch: Gebeta first. Store only pin, our own address fields and our own normalised area names; never cache provider results beyond their terms. Confirm Google terms on combining with non-Google search and Gebeta's storage terms.

## Consequences
Two vendors to manage.

## Revisit trigger
Pilot result; terms review.
