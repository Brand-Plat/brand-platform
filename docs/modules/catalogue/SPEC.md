# Catalogue — specification

## Purpose
Three-tier product catalogue: model, colour (the customer-visible article), size (what stock attaches to). Brands, categories, size charts, origin, activation gate.

## Identifier model
The three tiers have fixed contract names (ADR-0028): product = model (`productId`), variant = colour (`variantId`), offer = size (`offerId`). Ids are application-generated UUIDv7 (ADR-0012) and are owned by this module; no other module mints or reinterprets them. SKU, GTIN and slug are labels for people, URLs and scanners, never references. Price resolves from the variant and market; availability resolves from the offer.

## Source of knowledge and reference study
Saleor (variants, attributes). Public fashion-retail practice: model/colour/size tiers, status taxonomy (docs/architecture/DATA_SCHEMA.md).

## Ethiopia notes
English titles and descriptions; origin class per colour; VAT class per category; Kids hidden by flag until enabled.

## Data, events, permissions
Tables: catalogue.brands, categories, size_charts, size_chart_rows, product_models, product_colours, product_sizes.
Publishes: catalogue.changed. Consumes: media.ready, batch.accepted (gate inputs).
Permissions: catalogue.edit, catalogue.activate. Configuration: PRICE_MUST_BE_WHOLE_BIRR, IMAGE_REQUIRED_SHOTS, LOCAL_CONTENT_GUARD_MODE. Errors: CONTENT_NOT_PUBLISHED, VALIDATION_FAILED, CATALOGUE_OFFER_NOT_FOUND, CATALOGUE_OFFER_UNAVAILABLE.
Business rules: BR-STK-003, BR-STK-004, BR-STK-008, BR-LOC-001 (../../product/BUSINESS_RULES.md).

## Requirements
Requirement IDs are `CAT-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| CAT-001 | [0] | Model, colour and size entities exist with unique slug (colour) and unique SKU (size). | Given a model with two colours and three sizes each, when created, then slugs and SKUs are unique and duplicates are rejected with VALIDATION_FAILED. |
| CAT-002 | [0] | Public variant read returns colour, sizes with availability flags, current price and measurements when present; only ACTIVE colours are public. | Given a colour in DRAFT, when requested publicly, then CONTENT_NOT_PUBLISHED. |
| CAT-003 | [0] | Colour status machine DRAFT→READY→ACTIVE→HIDDEN→RETIRED is enforced in the domain layer. | Given a RETIRED colour, when activation is requested, then STATE_INVALID_TRANSITION and no change. |
| CAT-004 | [0] | Model carries gender_audience and ageGroup; KIDS content is excluded from public reads unless config catalogue.kids_enabled is true. | Given kids_enabled false, when listing colours, then no KIDS colours appear. |
| CAT-005 | [A] | Activation gate checks accepted batch, approved real photos with required shots, verified measurements, known origin and catalogue review and returns the list of blockers. | Given a colour missing the label shot, when activation is requested, then it fails with the blocker list. |
| CAT-006 | [A] | A colour cannot be ACTIVE with origin UNKNOWN. | Given origin UNKNOWN, when activated, then it is rejected. |
| CAT-007 | [A] | Size charts hold rows in centimetres with a measurement basis (FLAT, BODY, GARMENT_CIRCUMFERENCE); verified garment measurements are stored per size from receiving. | Given flat chest 54 cm, when stored with basis FLAT, then circumference is derived and the basis is preserved. |
| CAT-008 | [A] | Bulk CSV import with dry-run, row-level errors, idempotent by SKU, audit logged, run as a job. | Given a CSV with one bad row, when dry-run, then errors list the row and nothing is written. |
| CAT-009 | [A] | Category tree administration; each category has a vatClass. | Given a category without vatClass, when saved, then default STANDARD applies. |
| CAT-010 | [A] | Every change emits catalogue.changed with `variantId` and `productId` for search and cache updates. | Given a title edit, when saved, then one event is in the outbox in the same transaction. |
| CAT-011 | [B] | Attribute definitions per category with required attributes validated at READY (outline-driven validation). | Given a category requiring composition, when READY is requested without it, then the missing attribute is reported. |
| CAT-012 | [0] | Every reference to a tier (request bodies, cart lines, order lines, saved items, events, responses) uses `productId`, `variantId` or `offerId` (UUIDv7). SKU, GTIN and slug are never accepted as references. The only slug input is the by-slug lookup route, which resolves a public URL to a variant and returns its ids. | Given a request where an offerId is required, when a SKU is passed instead, then VALIDATION_FAILED and nothing is read or written; given a product colour slug, when GET /product-colours/by-slug/{slug} is called, then the response carries variantId and productId. |
| CAT-013 | [0] | Every colour has at least one size row. A product with no size options gets exactly one row with sizeLabel ONE_SIZE; the storefront never invents a size. Activation is rejected when a colour has no ACTIVE size. | Given a scarf with no sizes, when created, then one ONE_SIZE row exists with its own offerId; given a colour with only RETIRED sizes, when activated, then it fails with the blocker list. |
| CAT-014 | [0] | Size rows are never deleted. Retiring sets status RETIRED and the id stays resolvable. Public reads omit RETIRED and HIDDEN offers; resolving a retired offerId from a bag or an order returns it flagged unavailable. | Given a bag line whose size was retired, when the bag is read, then the line is returned with CATALOGUE_OFFER_UNAVAILABLE and the order history still resolves the id. |
| CAT-015 | [0] | Two public reads share one offer shape. Product detail (`GET /products/{productId}`) returns `productId` and `variants[]`, each with `variantId`, price and `offers[]`. Variant read (`GET /product-colours/{variantId}` and `/by-slug/{slug}`) returns one variant with `variantId`, `productId`, price, `offers[]` and a summary list of sibling variants. An offer carries offerId, size label and an availability status (IN_STOCK, LOW, OUT); never stock counts. Price sits on the variant. | Given a colour with three sizes, one at zero stock, when read by either route, then three offers appear, one OUT, no counts, and one price on the variant, and both reads give the same ids. |
| CAT-016 | [0] | The catalogue facade and two bulk endpoints (`POST /offers:resolve`, `POST /variants:resolve`) resolve lists of ids: offerIds to (offerId, variantId, productId, status) and variantIds to (variantId, productId, status). Unknown ids return CATALOGUE_OFFER_NOT_FOUND (for a variant, the same code with the id type in the problem detail). | Given one known and one unknown offerId, when resolved, then the known one returns its parents and the unknown one returns CATALOGUE_OFFER_NOT_FOUND; given a saved variantId, when resolved, then productId and status return. |
| CAT-017 | [C] | Saved items store `variantId` with an optional preferred `offerId`; they never store an offerId alone. Reading a list resolves variants through CAT-016. | Given a saved colour whose preferred size is OUT, when the list is read, then the item still shows with other available offers. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
