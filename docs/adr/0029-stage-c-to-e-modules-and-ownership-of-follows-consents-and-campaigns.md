# ADR-0029: Stage C to E modules and ownership of follows, consents and campaigns

Status: Accepted
Stage: C
Date: 2026-12-03
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Stages C to E have backend and shared concepts (reviews, saved items and boards, follows and feed, size and fit, recommendations, consent tooling, creator tiers, campaigns, forecasting, archival, second site, loyalty, corporate gift cards) that need requirement ids, tasks, test plans and one owning module each. Follows could sit in creators or in a new social module, and consents in notifications (marketing) or in identity (analytics and personalisation).

## Decision
1. Five new modules, first stage C, each with AGENTS.md, SPEC.md and TESTS.md: `reviews` (REV), `saved-items` (SAV), `social` (SOC), `fit` (FIT), `recommendations` (RCM).
2. `social` owns the follow relation and the feed read. `creators` keeps creators, looks and the closet and is read through its facade. ARCHITECTURE.md lists follows under social.
3. Consent ownership: marketing consents (SMS, email) stay in `notifications` (NTF-007); ANALYTICS and PERSONALISATION consents belong to `identity` (IDN-011) with withdrawal propagation (IDN-013) and staff consent-linking tooling (IDN-012, approval required).
4. Campaigns stay in `content` (CNT-011, CNT-012) as ARCHITECTURE.md already said; attribution carries an optional campaign id (ATT-012).
5. Sharing a board is Stage E (SAV-004), as in the parity matrix; saved items themselves are Stage C.
6. Stage E infrastructure items (second site, public tier, drills) are CFG-006 to CFG-008 in the config module, not a new module; forecasting is PUR-012 to PUR-014, archival ANL-009, transfers INV-013 and WHS-012, loyalty and corporate cards SVL-012 to SVL-014.
7. No marketplace, no creator-submitted content and no avatar or body-image AI are introduced (parity matrix P-048 stays "Skip").
8. API contracts for all of these routes are in docs/api/contracts/. Tasks are TC-001 to TC-009, TD-001 to TD-005 and TE-001 to TE-007, plus TB-020 for the new Stage B requirement SVL-011.

## Consequences
The module set has 32 modules. Reviews, saved items, follows and fit feedback are personal data and join the erasure list (`IDN-013`). A creator dashboard needs an authentication decision (`Q-007` in `OPEN_QUESTIONS.md`).

## Revisit trigger
Counsel changes the consent split; a review incentive scheme is proposed; follows need creator-visible identities; any Stage C module is extracted from the monolith.
