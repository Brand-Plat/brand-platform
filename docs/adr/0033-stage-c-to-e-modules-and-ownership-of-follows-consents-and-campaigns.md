# ADR-0033: Stage C to E modules and ownership of follows, consents and campaigns

Status: Accepted
Stage: C
Date: 2026-12-03
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: DA-008

## Context
A documentation audit found backend and shared concepts for Stages C to E (reviews, saved items and boards, follows and feed, size and fit, recommendations, consent tooling, creator tiers, campaigns, forecasting, archival, second site, loyalty, corporate gift cards) that had no requirement ids, tasks or test plans. Two documents disagreed on ownership: ARCHITECTURE.md listed "follow" under the creators module, while FEATURE_PARITY_MATRIX.md (P-016, P-017, P-024, P-047) named new modules for reviews, saved items, social and a later fit service. Consents were split between NTF-007 (notification preferences and marketing consents) and an unnamed owner for analytics and personalisation consents.

## Decision
1. Five new modules, first stage C, each with AGENTS.md, SPEC.md and TESTS.md: `reviews` (REV), `saved-items` (SAV), `social` (SOC), `fit` (FIT), `recommendations` (RCM).
2. `social` owns the follow relation and the feed read. `creators` keeps creators, looks and the closet and is read through its facade. The "follow" entry is removed from the creators row in ARCHITECTURE.md.
3. Consent ownership: marketing consents (SMS, email) stay in `notifications` (NTF-007); ANALYTICS and PERSONALISATION consents belong to `identity` (IDN-011) with withdrawal propagation (IDN-013) and staff consent-linking tooling (IDN-012, approval required).
4. Campaigns stay in `content` (CNT-011, CNT-012) as ARCHITECTURE.md already said; attribution carries an optional campaign id (ATT-012).
5. Sharing a board is Stage E (SAV-004), as in the parity matrix; saved items themselves are Stage C.
6. Stage E infrastructure items (second site, public tier, drills) are CFG-006 to CFG-008 in the config module, not a new module; forecasting is PUR-012 to PUR-014, archival ANL-009, transfers INV-013 and WHS-012, loyalty and corporate cards SVL-012 to SVL-014.
7. No marketplace, no creator-submitted content and no avatar or body-image AI are introduced (parity matrix P-048 stays "Skip").
8. API contracts for all of these routes are in docs/api/contracts/. Tasks are TC-001 to TC-009, TD-001 to TD-005 and TE-001 to TE-007, plus TB-020 for the new Stage B requirement SVL-011.

## Consequences
Founder approved 2026-12-04 under DA-008. The module set grows from 27 to 32 and ADRs run 0001 to 0043 (reconciled through DA-007/DA-008); `tools/source_of_truth.py` and `tools/da005_validation.py` pin both. Requirement IDs grew from 274 to 318 under this decision (and stand at 320 after `IDN-014` and `CFG-009` in ADR-0040), and error codes grew from 67 to 71. Task coverage spans `TC-001` to `TC-009`, `TD-001` to `TD-005`, `TE-001` to `TE-007`, and `TB-020`. Reviews, saved items, follows and fit feedback are personal data and join the erasure list (`IDN-013`). A creator dashboard needs an authentication decision (`Q-007` in `OPEN_QUESTIONS.md`).

## Revisit trigger
Counsel changes the consent split; a review incentive scheme is proposed; follows need creator-visible identities; any Stage C module is extracted from the monolith.
