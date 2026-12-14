# Creators and looks — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is A; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: creators.creators, looks, look_assets, look_items, closet_picks, content_licences, creator_contracts; [B] creator_verifications; [D] creator_tiers, creator_tier_assignments, look_ranking_rules, look_imports
- Publishes events: look.published, look.unpublished
- Consumes events: stock.changed, media.ready, catalogue.changed
- May call (facades only): media, catalogue, inventory (availability read), permissions
- Business rules: BR-CRE-001, BR-CRE-002, BR-CRE-003, BR-CRE-004
- Errors used: LOOK_NO_PURCHASABLE_ITEM, LOOK_LICENCE_INVALID, CREATOR_NOT_FOUND, STATE_INVALID_TRANSITION, APPROVAL_REQUIRED, APPROVAL_SELF_NOT_ALLOWED, RESOURCE_NOT_FOUND
- Permissions: creators.manage, creators.look.edit, creators.look.publish
- Config keys: LOOK_MIN_ITEMS, ATTRIBUTION_WINDOW_DAYS

## Invariants
- A published look has at least one purchasable exact item
- A published look has a valid licence, creator approval and a disclosure label
- No customer-facing creator data includes personal contact details

## Layout
`apps/server/src/modules/creators/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA_STAGE_A.md, ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage A DDL in DATA_SCHEMA_STAGE_A.md (the SQL tests in tests/sql must still pass).
