# ADR-0032: Canonical catalogue identifiers: productId, variantId, offerId

Status: Accepted
Stage: 0
Date: 2026-12-01
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
A storefront audit found that the documents use model, colour and size, while the storefront contracts (bag, wishlist, product detail, recommendations) use Product, Variant and Offer. The glossary said "Offer: not used" because we sell only our own stock and have no seller offers. Both vocabularies describe the same three tiers, so the contract needed one agreed mapping.

## Decision
1. Three canonical ids, all UUIDv7 (ADR-0015), owned by the catalogue module:
   - `productId` = `catalogue.product_models.id` (the style)
   - `variantId` = `catalogue.product_colours.id` (the customer-visible colour)
   - `offerId` = `catalogue.product_sizes.id` (one purchasable size of one colour)
2. "Offer" stays as the contract name with a narrow meaning: a storefront read-model of our own size row. It is not a marketplace seller offer; there is no seller, condition, channel or competing offer.
3. SKU, GTIN and slug are labels, never references, and are never reused.
4. Price resolves from the variant and market. Availability resolves from the offer and is exposed as a status (IN_STOCK, LOW, OUT), never as counts.
5. The bag stores `offerId` only (column `checkout.cart_lines.size_id`; the API maps the name). Price is re-resolved on every read and snapshotted when checkout starts.
6. Saved items (wishlist, Stage C) store `variantId` with an optional preferred `offerId`, because people save a colour and the size may be out of stock today.
7. A product with no size options has exactly one real size row labelled `ONE_SIZE`; the storefront never invents a size.
8. Size rows are never deleted. Retiring sets status RETIRED so old bags, orders and saved items still resolve.
9. Contracts (CAT-012, CAT-015, CAT-016):
   - Product detail `GET /products/{productId}` returns `productId` and `variants[]`, each with `variantId`, price and `offers[]`.
   - Variant read `GET /product-colours/{variantId}` and `GET /product-colours/by-slug/{slug}` returns one variant with `variantId`, `productId`, price, `offers[]` and sibling variants. The slug route exists only to turn a public URL into ids; a slug is never accepted as a reference anywhere else.
   - Bulk resolution `POST /offers:resolve` and `POST /variants:resolve`.
   - Bag lines use `offerId`; saved items use `variantId`; recommendations return `productId` and `variantId`, never an `offerId`.
   - The earlier combined id-or-slug route is not defined in this pack. If the storefront still calls an older shape, it keeps a one-release alias on its own side; the platform API has no alias.

## Consequences
Physical column names stay as they are (`size_id`, `colour_id`); only the API and the glossary use the new names. New requirements CAT-012 to CAT-017 and error codes CATALOGUE_OFFER_NOT_FOUND and CATALOGUE_OFFER_UNAVAILABLE. Exact HTTP response field shapes are still to be verified against the live adapter during the storefront baseline audit (T0-001).

## Revisit trigger
Marketplace or seller listings become a product decision (not planned), or the wishlist stage starts.
