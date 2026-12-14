# Catalogue — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| unit | Status machine transitions legal and illegal |
| integration | Slug and SKU uniqueness; KIDS flag filtering; outbox event in same transaction |
| contract | Public product read matches OpenAPI; problem responses typed |
| property | Measurement basis conversions are reversible within tolerance |
| contract | Product detail and variant read return the same ids and offer shape; SKU or slug in place of an id is rejected except on the by-slug route (CAT-012, CAT-015) |
| integration | ONE_SIZE row for no-option products; retired size still resolves from a bag and an order (CAT-013, CAT-014, CAT-016) |
| e2e | Activation gate blockers shown in back-office |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `CAT-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| CAT-001 | integration | `CAT-001: slug and SKU uniqueness enforced on model, colour, and size creation` |
| CAT-002 | contract | `CAT-002: public variant read rejects DRAFT colours with CONTENT_NOT_PUBLISHED` |
| CAT-003 | unit | `CAT-003: colour status machine enforces legal and illegal transitions` |
| CAT-004 | integration | `CAT-004: KIDS colours are excluded from public reads when kids_enabled is false` |
| CAT-005 | e2e | `CAT-005: activation gate returns blocker list when required shots are missing` |
| CAT-006 | unit | `CAT-006: activation is rejected when colour origin is UNKNOWN` |
| CAT-007 | property | `CAT-007: measurement basis conversions preserve basis and derive circumference` |
| CAT-008 | integration | `CAT-008: bulk CSV dry-run reports row errors without writing` |
| CAT-009 | integration | `CAT-009: category without explicit vatClass defaults to STANDARD` |
| CAT-010 | integration | `CAT-010: catalogue edit writes catalogue.changed outbox event in same transaction` |
| CAT-012 | contract | `CAT-012: SKU input where offerId is required fails and by-slug returns variantId and productId` |
| CAT-013 | integration | `CAT-013: no-option product creates ONE_SIZE row and retired-only sizes fail activation` |
| CAT-014 | integration | `CAT-014: retired size remains resolvable in bag and order history with unavailable flag` |
| CAT-015 | contract | `CAT-015: product detail and variant read share offer shape without stock counts` |
| CAT-016 | contract | `CAT-016: bulk offer and variant resolve endpoints handle known and unknown ids` |

## Invariants (property or database level)
- SKU and slug are never reused
- Public reads never include DRAFT, HIDDEN or RETIRED colours
- No personal data in this module

## Stage C to E test plan

Written before implementation. Every test title starts with the requirement id so `pnpm check:trace` finds it.

| Requirement | Type | Test title |
|---|---|---|
| CAT-017 | integration | `CAT-017: list resolves a saved colour whose preferred size is OUT` |
| CAT-017 | unit | `CAT-017: offer id alone is rejected` |
| CAT-017 | contract | `CAT-017: saved item payload carries variantId and optional offerId` |
